# Agent instructions

## Adding or editing blog posts

People on the marketing team ask agents to publish blog posts. Follow
[content/README.md](content/README.md) for the file format, then:

- One post = `content/blog/<slug>.md`. The slug is the URL: lower-case
  letters, digits and single hyphens, usually from the title.
- Never rename or delete a published post's file; that breaks its URL.
  Changing the title inside the file is fine.
- Put the cover in `public/blog/<slug>/cover.<png|jpg|webp>` and set `image`
  and `imageAlt` (a real description of the image, not the title).
- Use an existing tag (`grep -h "^tags" content/blog/*.md`) unless the person
  asks for a new category.
- Keep the author's wording. Only fix Markdown formatting, and tell them about
  typos instead of rewriting.
- No em dashes in titles, descriptions or headings.
- `draft: true` when the person says it isn't ready to go live.
- Run `npm test` and `npm run build`; the build fails with the file name on bad
  frontmatter. Fix it before opening a PR.
- Work on a new branch and open a PR. Don't push to `main` and don't merge.
  Give the person the PR link and tell them the Vercel preview link appears on
  it in a few minutes.
