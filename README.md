# piyush2005-code.github.io

`npm run dev` starts the site locally. Pushing to `dep` publishes it.

## Writing a blog post

Add a Markdown file to `content/blog/`. Its name becomes the address, so `my-post.md` appears at `/blog/my-post/`.

```markdown
---
title: My post
date: 2026-12-30
summary: One or two sentences for the list.
tags: Robotics, C++
cover: /blog/my-picture.webp
coverAlt: What the picture shows
draft: true
---

The post itself.
```

`tags`, `cover`, `coverAlt` and `draft` are optional. Pictures go in `public/blog/`. A draft shows up under `npm run dev` at `/blog/`, but is left out of the published site.
