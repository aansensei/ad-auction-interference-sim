import type { Plugin } from 'vite';
import { pages, tagline, type Page, type Path } from './src/data/pages';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// absolute links need the public address, and a build on the host must not go live without it
export function siteUrl(env: Record<string, string | undefined>) {
  if (!env.SITE_URL && env.WORKERS_CI) throw new Error('Set SITE_URL to the public address, for example https://example.com');
  return env.SITE_URL ? new URL(env.SITE_URL).origin : '';
}

function about(site: string) {
  const person = (name: string, github: string) => ({ '@type': 'Person', name, url: 'https://github.com/' + github });
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', name: 'Same Wallet', alternateName: `Same Wallet: ${tagline}`, url: site + '/' },
    { '@type': 'WebApplication', name: 'Same Wallet', url: site + '/', description: pages['/'].description, image: site + pages['/'].image,
      applicationCategory: 'BusinessApplication', operatingSystem: 'Any', sameAs: 'https://github.com/aansensei/ad-auction-interference-sim', inLanguage: 'en', isAccessibleForFree: true, license: 'https://opensource.org/license/mit',
      author: [person('An Nguyen', 'aansensei'), person('Toan Nguyen', 'kitgcoat118')] },
  ] };
}

export function head(path: Path, site: string, verification = '') {
  const page: Page = pages[path];
  const meta = (kind: 'name' | 'property', key: string, value: string) => `<meta ${kind}="${key}" content="${escape(value)}" />`;
  return [
    `<title>${escape(page.title)}</title>`,
    meta('name', 'description', page.description),
    site && `<link rel="canonical" href="${site}${path}" />`,
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'Same Wallet'),
    meta('property', 'og:title', page.title),
    meta('property', 'og:description', page.description),
    site && meta('property', 'og:url', site + path),
    meta('property', 'og:image', site + page.image),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', page.imageAlt),
    meta('name', 'twitter:card', 'summary_large_image'),
    path === '/' && verification && meta('name', 'google-site-verification', verification),
    path === '/' && site && `<script type="application/ld+json">${JSON.stringify(about(site)).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n    ');
}

// what a reader or a crawler without JavaScript gets
export function plainText(path: Path) {
  const links = (Object.entries(pages) as [Path, Page][]).filter(([p]) => p !== path).map(([p, page]) => `<li><a href="${p}">${escape(page.title)}</a></li>`);
  return `<noscript><h1>${escape(pages[path].title)}</h1><p>${escape(pages[path].description)}</p><p>The interactive parts need JavaScript.</p><ul>${links.join('')}</ul></noscript>`;
}

export const robots = (site: string) => 'User-agent: *\nAllow: /\n' + (site && `\nSitemap: ${site}/sitemap.xml\n`);

export const sitemap = (site: string) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(pages).map(path => `  <url><loc>${site}${path}</loc></url>`).join('\n')}
</urlset>
`;

// link previews never run JavaScript, so every page gets its own HTML file with its own tags
export function seo(env: Record<string, string | undefined>): Plugin {
  const site = siteUrl(env), home = head('/', site, env.GOOGLE_SITE_VERIFICATION), homeText = plainText('/');
  return {
    name: 'seo',
    enforce: 'post',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('<!-- page tags -->', () => home).replace('<!-- page text -->', () => homeText) },
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') this.error('index.html is missing');
      const html = String(index.source);
      if (!html.includes(home) || !html.includes(homeText)) this.error('the page tags or text are missing from index.html');
      const file = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      for (const path of Object.keys(pages) as Path[]) if (path !== '/') file(path.slice(1) + '.html', html.replace(home, () => head(path, site)).replace(homeText, () => plainText(path)));
      file('404.html', html.replace(home, () => '<title>Page not found | Same Wallet</title>\n    <meta name="robots" content="noindex" />'));
      file('robots.txt', robots(site));
      if (site) file('sitemap.xml', sitemap(site));
    },
  };
}
