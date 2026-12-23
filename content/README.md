# Blog posts

Each post is one Markdown file in `content/blog/`. The file name is the URL:
`content/blog/egress-fees.md` is published at `/blog/egress-fees`.

```md
---
title: Why egress fees break AI budgets
description: One or two sentences for the card, search results and link previews
date: 2026-11-18
author: Jane Example
tags: [AI & data, Storage costs]
image: /blog/egress-fees/cover.png
imageAlt: Chart of egress costs by provider
---

The post, in Markdown.
```

- `title` is required. A published post also needs a `date` that is not in the
  future, which the tests check. Everything else is optional.
- `tags` are the blog's categories. A post with no `image` gets a generated
  cover in its first tag's colours.
- Put images in `public/blog/<slug>/` and reference them from `/blog/<slug>/…`.
- To serve smaller images on phones, write the image as HTML with `srcset` and `sizes`:
  `<img src="/blog/<slug>/chart-1440.jpg" srcset="/blog/<slug>/chart-720.jpg 720w, /blog/<slug>/chart-1440.jpg 1440w" sizes="(min-width: 768px) 720px, 100vw" alt="…">`.
- `draft: true` shows the post in `npm run dev` but leaves it out of production builds.
- Don't rename a published post's file: that changes its URL.

The build checks every post and fails with the file name if a field is
missing, misspelled or malformed. See `scripts/vite-plugin-blog.mjs`.
