import { readFileSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { marked } from 'marked';

/**
 * The blog: turns every Markdown file in content/blog into a static page.
 *
 *   content/blog/my-post.md  →  /blog/my-post/
 *   all posts, newest first  →  /blog/ and /blog/rss.xml
 *
 * To add a post, add a file. The header between the `---` lines takes:
 *   title, date (YYYY-MM-DD), summary   required
 *   tags       comma-separated
 *   cover      image path from public/, with `coverAlt` describing it
 *   draft      true keeps the post out of the published site; `npm run dev` still shows it
 */
const SITE = 'https://piyush2005-code.github.io';
const AUTHOR = 'Piyush Singh Bhati';
const INTRO = 'Notes on systems software, machine learning and the machines I build.';
const CONTENT = resolve(__dirname, 'content/blog');
const ENTRY = 'src/blog/main.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = (s) => s.toLowerCase().replace(/<[^>]+>|&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      return `<h${depth} id="${slugify(html)}">${html}</h${depth}>\n`;
    },
    table(token) {
      const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`;
      return `<div class="post-table" tabindex="0"><table><thead>${row(token.header, 'th')}</thead><tbody>${token.rows.map((r) => row(r, 'td')).join('')}</tbody></table></div>\n`;
    },
  },
});

function readPost(file) {
  const [, header, body] = readFileSync(join(CONTENT, file), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/) ?? [];
  if (!header) throw new Error(`content/blog/${file} needs a header between two --- lines`);
  const meta = Object.fromEntries(header.split(/\r?\n/).filter((l) => l.includes(':')).map((l) => {
    const at = l.indexOf(':');
    return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
  }));
  ['title', 'date', 'summary'].forEach((key) => { if (!meta[key]) throw new Error(`content/blog/${file} has no ${key}`); });
  const when = new Date(`${meta.date}T00:00:00Z`);
  if (Number.isNaN(when.getTime())) throw new Error(`content/blog/${file}: write the date as YYYY-MM-DD`);
  return {
    ...meta,
    slug: file.replace(/\.md$/, ''),
    when,
    draft: meta.draft === 'true',
    tags: (meta.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
    minutes: Math.max(1, Math.round(body.replace(/<[^>]+>/g, ' ').split(/\s+/).length / 220)),
    html: marked.parse(body),
  };
}

const readPosts = (withDrafts) => readdirSync(CONTENT).filter((f) => f.endsWith('.md')).map(readPost)
  .filter((p) => withDrafts || !p.draft)
  .sort((a, b) => b.when - a.when || b.slug.localeCompare(a.slug));

const day = (p) => p.when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const meta = (p) => `<p class="post-meta"><time datetime="${esc(p.date)}">${day(p)}</time><span>${p.minutes} min read</span>${p.draft ? '<span>Draft</span>' : ''}</p>`;
const tags = (p) => (p.tags.length ? `<ul class="post-tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');

const LINKS = [['/#about', 'About'], ['/#featured', 'Featured'], ['/#research', 'Research'], ['/#projects', 'Projects'], ['/#skills', 'Skills'], ['/blog/', 'Blog']];
const links = () => LINKS.map(([href, text]) => `<a href="${href}"${text === 'Blog' ? ' class="active"' : ''}>${text}</a>`).join('');

function page({ title, description, path, image, type = 'website', main, head }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="theme-color" content="#050b18" />
  <link rel="canonical" href="${SITE}${path}" />
  <link rel="alternate" type="application/rss+xml" title="${AUTHOR}" href="/blog/rss.xml" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:url" content="${SITE}${path}" />
  <meta property="og:image" content="${SITE}${esc(image ?? '/Portrait.png')}" />
  <meta name="twitter:card" content="summary_large_image" />
  ${head}
</head>
<body class="blog-page">
  <a class="skip-link" href="#main">Skip to content</a>
  <div id="scroll-progress" aria-hidden="true"></div>
  <nav id="navbar" aria-label="Main">
    <div class="nav-inner">
      <a href="/" class="nav-logo" aria-label="Piyush Singh Bhati, home"><span class="brace">&lt;</span>PSB<span class="brace">/&gt;</span></a>
      <div class="nav-links">${links()}<a href="/#contact" class="nav-cta">Get in Touch</a></div>
      <button class="nav-hamburger" id="hamburger" aria-label="Menu" aria-expanded="false" aria-controls="nav-mobile">
        <svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7h16M3 12h16M3 17h16" /></svg>
      </button>
    </div>
    <div class="nav-mobile" id="nav-mobile">${links()}<a href="/#contact">Contact</a></div>
  </nav>
  ${main}
  <footer>
    <div class="footer-inner">
      <div class="footer-logo">&lt;PSB/&gt;</div>
      <div class="footer-links">
        <a href="/">Portfolio</a>
        <a href="/blog/rss.xml">RSS</a>
        <a href="https://github.com/Piyush2005-code" target="_blank" rel="noopener">GitHub</a>
        <a href="https://linkedin.com/in/piyush-singh-bhati-5a074929a" target="_blank" rel="noopener">LinkedIn</a>
      </div>
    </div>
  </footer>
</body>
</html>
`;
}

const picture = (p, eager) => (p.cover ? `<img src="${esc(p.cover)}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} />` : '');

const indexPage = (posts, head) => page({
  title: `Blog — ${AUTHOR}`,
  description: INTRO,
  path: '/blog/',
  image: posts[0]?.cover,
  head,
  main: `<main id="main" class="blog-index">
    <header class="blog-head"><h1>Blog</h1><p>${INTRO}</p></header>
    ${posts.length ? `<ol class="blog-list">${posts.map((p, i) => `
      <li><article class="blog-item">
        <div class="blog-item-pic">${picture(p, i === 0)}</div>
        <div class="blog-item-text">
          ${meta(p)}
          <h2><a href="/blog/${p.slug}/">${esc(p.title)}</a></h2>
          <p class="blog-item-summary">${esc(p.summary)}</p>
          ${tags(p)}
        </div>
      </article></li>`).join('')}</ol>` : '<p class="blog-empty">No posts yet.</p>'}
  </main>`,
});

const postPage = (posts, i, head) => {
  const p = posts[i];
  const next = posts.length > 1 ? posts[(i + 1) % posts.length] : null;
  return page({
    title: `${p.title} — ${AUTHOR}`,
    description: p.summary,
    path: `/blog/${p.slug}/`,
    image: p.cover,
    type: 'article',
    head,
    main: `<main id="main" class="post">
    <article>
      <header class="post-head">
        <a class="post-back" href="/blog/">All posts</a>
        <h1>${esc(p.title)}</h1>
        <p class="post-summary">${esc(p.summary)}</p>
        ${meta(p)}
      </header>
      ${p.cover ? `<img class="post-cover" src="${esc(p.cover)}" alt="${esc(p.coverAlt ?? '')}" fetchpriority="high" />` : ''}
      <div class="post-body">${p.html}</div>
      ${tags(p)}
    </article>
    ${next ? `<a class="post-next" href="/blog/${next.slug}/"><span>Read next</span><strong>${esc(next.title)}</strong></a>` : ''}
  </main>`,
  });
};

const feed = (posts) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${AUTHOR}</title><link>${SITE}/blog/</link><description>${INTRO}</description><language>en</language>
<atom:link href="${SITE}/blog/rss.xml" rel="self" type="application/rss+xml" />
${posts.map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}/blog/${p.slug}/</link><guid>${SITE}/blog/${p.slug}/</guid><pubDate>${p.when.toUTCString()}</pubDate><description>${esc(p.summary)}</description></item>`).join('\n')}
</channel></rss>
`;

/** Every generated file of the blog, by its path in the site. */
function render(posts, head) {
  return {
    'blog/index.html': indexPage(posts, head),
    'blog/rss.xml': feed(posts),
    ...Object.fromEntries(posts.map((p, i) => [`blog/${p.slug}/index.html`, postPage(posts, i, head)])),
  };
}

export default function blog() {
  return {
    name: 'blog',
    enforce: 'post',

    configureServer(server) {
      server.watcher.add(CONTENT);
      server.watcher.on('all', (_, file) => { if (file.startsWith(CONTENT)) server.ws.send({ type: 'full-reload' }); });
      server.middlewares.use(async (req, res, next) => {
        const path = req.url.split('?')[0];
        if (path !== '/blog' && !path.startsWith('/blog/')) return next();
        try {
          const files = render(readPosts(true), `<script type="module" src="/${ENTRY}"></script>`);
          if (path.endsWith('.xml') && files[path.slice(1)]) {
            res.setHeader('Content-Type', 'application/xml');
            return res.end(files[path.slice(1)]);
          }
          const html = files[`${path.replace(/^\/|\/$/g, '')}/index.html`];
          if (!html) return next();
          if (!path.endsWith('/')) { res.writeHead(302, { Location: `${path}/` }); return res.end(); }
          res.setHeader('Content-Type', 'text/html');
          return res.end(await server.transformIndexHtml(path, html));
        } catch (error) { return next(error); }
      });
    },

    generateBundle(_, bundle) {
      const entry = Object.values(bundle).find((c) => c.type === 'chunk' && c.isEntry && c.name === 'blog');
      // Shared styles first, the blog's own last, so its rules win
      const css = new Set();
      const seen = new Set();
      const collect = (chunk) => {
        if (!chunk || seen.has(chunk)) return;
        seen.add(chunk);
        chunk.imports.forEach((file) => collect(bundle[file]));
        chunk.viteMetadata?.importedCss.forEach((file) => css.add(file));
      };
      collect(entry);
      const head = [
        ...[...css].sort((a, b) => a.includes('/blog-') - b.includes('/blog-')).map((file) => `<link rel="stylesheet" href="/${file}" />`),
        `<script type="module" src="/${entry.fileName}"></script>`,
      ].join('\n  ');
      Object.entries(render(readPosts(false), head)).forEach(([fileName, source]) => this.emitFile({ type: 'asset', fileName, source }));
    },
  };
}
