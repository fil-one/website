#!/usr/bin/env node
/**
 * One-off export: published HubSpot blog posts → Markdown files in the repo.
 *
 *   HUBSPOT_PRIVATE_APP_ACCESS_TOKEN=YOUR_API_KEY_HERE node scripts/export-hubspot-blog.mjs [options]
 *
 * Options
 *   --dry-run        Fetch and convert, print the report, write nothing.
 *   --force          Overwrite Markdown files and images that already exist.
 *   --out <dir>      Where posts go (default content/blog).
 *   --images <dir>   Where images go (default public/blog, served at /blog).
 *
 * Reads posts through the same helpers the live site uses (scripts/blog-export/hubspot.mjs),
 * so it sees exactly what /blog shows: published posts in the Fil One blog
 * group, with authors and tags resolved. HubSpot-hosted images (cover and
 * inline) are downloaded so the posts no longer depend on HubSpot's file
 * server. Images hosted anywhere else are left as links and listed in the report.
 *
 * The token only needs the read-only CMS blog scope. It is read from the
 * environment and never printed or written anywhere.
 */

import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MAX_LIMIT,
  fetchPublishedPage,
  fetchPublishedPostById,
  getHubSpotConfig,
} from "./blog-export/hubspot.mjs";
import { isSafeSlug, localSlug, planImages, postToMarkdown, withPaths } from "./blog-export/convert.mjs";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_PAGES = 20;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

const EXTENSION_FOR_TYPE = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
};

function parseArgs(argv) {
  const options = { dryRun: false, force: false, out: "content/blog", images: "public/blog" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--force") options.force = true;
    else if (arg === "--out") options.out = argv[++i];
    else if (arg === "--images") options.images = argv[++i];
    else throw new Error(`unknown option ${arg}`);
  }
  return options;
}

async function listPublishedPosts(config) {
  const summaries = [];
  let after;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { results, paging } = await fetchPublishedPage({ ...config, limit: MAX_LIMIT, after });
    summaries.push(...results);
    after = paging?.next?.after;
    if (!after) return summaries;
  }
  console.warn(`Stopped after ${MAX_PAGES} pages; some posts may be missing.`);
  return summaries;
}

/** Download one image, returning the bytes and the extension to save it with. */
async function downloadImage(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/")) throw new Error(`not an image (${type || "no content type"})`);
  // An SVG in public/ is served from the site's own origin, and opened directly
  // it can run script there. Leave SVGs linked where they are instead.
  if (type === "image/svg+xml") throw new Error("SVG, left as a link (SVGs can carry script)");
  if (!EXTENSION_FOR_TYPE[type]) throw new Error(`unsupported image type ${type}`);

  const declared = Number(response.headers.get("content-length"));
  if (declared > MAX_IMAGE_BYTES) throw new Error(`larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB`);

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error(`larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB`);

  return { bytes, ext: EXTENSION_FOR_TYPE[type] };
}

async function exportPost(post, options, report) {
  const slug = localSlug(post.slug);
  const entry = { slug, title: post.name, warnings: [], images: 0 };
  report.push(entry);

  if (!isSafeSlug(slug)) {
    entry.skipped = `unusable slug "${post.slug}"`;
    return;
  }

  const markdownPath = resolve(rootDir, options.out, `${slug}.md`);
  if (existsSync(markdownPath) && !options.force) {
    entry.skipped = "already exported (use --force to overwrite)";
    return;
  }

  const { images, external } = planImages(post);
  const imageMap = new Map();

  for (const image of images) {
    try {
      const { bytes, ext } = await downloadImage(image.url);
      const placed = withPaths(image, image.ext || ext || "img");
      const target = resolve(rootDir, options.images, slug, placed.fileName);
      if (!options.dryRun && (options.force || !existsSync(target))) {
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
      }
      imageMap.set(image.url, placed.publicPath);
      entry.images += 1;
    } catch (error) {
      entry.warnings.push(`image not downloaded, still points at HubSpot: ${image.url} (${error.message})`);
    }
  }
  for (const url of external) entry.warnings.push(`external image left as a link: ${url}`);

  const { markdown, warnings } = postToMarkdown(post, imageMap);
  entry.warnings.push(...warnings);

  if (!options.dryRun) {
    await mkdir(dirname(markdownPath), { recursive: true });
    await writeFile(markdownPath, markdown);
  }
  entry.written = true;
}

function printReport(report, options) {
  const written = report.filter((entry) => entry.written);
  const skipped = report.filter((entry) => entry.skipped);
  const images = written.reduce((sum, entry) => sum + entry.images, 0);
  const verb = options.dryRun ? "Would write" : "Wrote";

  console.log(`\n${verb} ${written.length} post(s) to ${options.out}/ and ${images} image(s) to ${options.images}/.`);

  if (skipped.length) {
    console.log(`\nSkipped ${skipped.length}:`);
    for (const entry of skipped) console.log(`  - ${entry.slug}: ${entry.skipped}`);
  }

  const withWarnings = written.filter((entry) => entry.warnings.length);
  if (withWarnings.length) {
    console.log(`\nReview ${withWarnings.length} post(s):`);
    for (const entry of withWarnings) {
      console.log(`  ${entry.slug}`);
      for (const warning of entry.warnings) console.log(`    - ${warning}`);
    }
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = getHubSpotConfig();
  if (!config.accessToken) {
    console.error("Set HUBSPOT_PRIVATE_APP_ACCESS_TOKEN (read-only CMS blog scope) and run again.");
    process.exitCode = 1;
    return;
  }

  console.log("Listing published posts…");
  const summaries = await listPublishedPosts(config);
  console.log(`Found ${summaries.length} published post(s).`);

  const report = [];
  const seen = new Set();

  for (const summary of summaries) {
    const slug = localSlug(summary.slug);
    if (seen.has(slug)) {
      report.push({ slug, title: summary.name, warnings: [], skipped: `duplicate slug (HubSpot id ${summary.id})` });
      continue;
    }
    seen.add(slug);

    process.stdout.write(`  ${slug}\n`);
    // Sequential on purpose: HubSpot rate-limits private apps per 10 seconds.
    const post = await fetchPublishedPostById({ ...config, id: summary.id });
    if (!post) {
      report.push({ slug, title: summary.name, warnings: [], skipped: "no longer published" });
      continue;
    }
    await exportPost(post, options, report);
  }

  printReport(report, options);
}

main().catch((error) => {
  // HubSpotError carries only the status code; nothing here includes the token.
  console.error(`Export failed: ${error.status ? `HubSpot responded ${error.status}` : error.message}`);
  process.exitCode = 1;
});
