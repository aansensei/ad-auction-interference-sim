import type { Plugin } from 'vite';
import { firstSize, pages, tagline, type Page, type Path } from './src/data/pages';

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

// the size is written here too, or the mark fills the screen when styles are late
const mark = '<svg class="brand-mark" width="30" height="21" viewBox="0 0 102 72"><path class="brand-silver" d="M0 0h21l15 30v42ZM51 0l15 30v42L51 42Z"/><path class="brand-orange" d="M36 30 51 0v42L36 72ZM66 30 81 0h21L66 72Z"/></svg>';

// the home card before anyone touches it, so it is on screen before the app is
const money = (side: string, label: string) => `<span class="wallet-engraved wallet-bottom-${side}"><small>${label}</small><strong>$50</strong></span>`;
const readout = (value: string, label: string) => `<div><div class="number">${value}</div><div class="cap">${label}</div></div>`;
const homeCard = '<p class="lead">Drag the line. Both versions share one $100 budget.</p>'
  + '<div class="wallet-rig"><div class="wallet-tilt"><div class="wallet-card wallet-shadow"><div class="wallet-silver"></div><div class="wallet-orange" style="clip-path:inset(0 0 0 50%)"></div><div class="wallet-grain"></div>'
  + '<div class="wallet-seam" style="transform:translateX(50%)"><span></span></div><span class="wallet-engraved wallet-top-left" style="max-width:35%">Same Wallet</span><span class="wallet-engraved wallet-top-right">$100 a day</span>'
  + money('left', 'Old version') + money('right', 'New version') + '</div></div></div>'
  + `<div class="readouts">${readout('0.0%', 'What your A/B test reports')}${readout('$0', 'What you gained')}<p class="cap hero-example">An example. Drag the line to change it.</p></div>`;

// the same wallet as components/Loading, drawn before the app is there
const loading = '<div class="loading"><div class="loading-card"><div><div class="wallet-card"><div class="wallet-silver"></div><div class="wallet-orange"></div><div class="wallet-grain"></div></div></div></div><p class="cap loading-text"><span>Loading</span><span>Still loading. Thanks for waiting.</span></p></div>';

// header and heading drawn by HTML and CSS alone, so a slow network does not leave a blank page
export function firstPaint(path: Path) {
  const page: Page = pages[path];
  const heading = page.first?.split('\n').map(escape).join('<br />');
  const body = path === '/'
    ? `<div class="hero center"><div class="inner"><div class="hero-title"><p class="hero-name">${tagline}</p><p class="d1">${heading}</p></div>${homeCard}</div></div>`
    : `<div class="boot-page${path === '/check' ? ' boot-paper' : path === '/play' ? ' dark' : ''}">${heading ? `<div class="section page"><div class="inner"><p class="${firstSize(path)}">${heading}</p></div></div>` : ''}${loading}</div>`;
  return `<div id="boot" aria-hidden="true"><div class="navigation"><div class="navigation-inner"><span class="brand">${mark}Same Wallet</span></div></div>${body}</div>`;
}

export const robots = (site: string) => 'User-agent: *\nAllow: /\n' + (site && `\nSitemap: ${site}/sitemap.xml\n`);

export const sitemap = (site: string) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(pages).map(path => `  <url><loc>${site}${path}</loc></url>`).join('\n')}
</urlset>
`;

// link previews never run JavaScript, so every page gets its own HTML file with its own tags
export function seo(env: Record<string, string | undefined>): Plugin {
  const site = siteUrl(env), home = head('/', site, env.GOOGLE_SITE_VERIFICATION), homeText = plainText('/'), homeBoot = firstPaint('/');
  return {
    name: 'seo',
    enforce: 'post',
    // the dev server adds styles by script, so a first paint there would flash without any
    transformIndexHtml: { order: 'pre', handler: (html, { server }) => html.replace('<!-- page tags -->', () => home).replace('<!-- page text -->', () => homeText).replace('<!-- first paint -->', () => server ? '' : homeBoot) },
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') this.error('index.html is missing');
      const html = String(index.source);
      if (![home, homeText, homeBoot].every(part => html.includes(part))) this.error('the page tags, text or first paint are missing from index.html');
      const file = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      for (const path of Object.keys(pages) as Path[]) if (path !== '/') file(path.slice(1) + '.html', html.replace(home, () => head(path, site)).replace(homeText, () => plainText(path)).replace(homeBoot, () => firstPaint(path)));
      file('404.html', html.replace(home, () => '<title>Page not found | Same Wallet</title>\n    <meta name="robots" content="noindex" />').replace(homeBoot, () => ''));
      file('robots.txt', robots(site));
      if (site) file('sitemap.xml', sitemap(site));
    },
  };
}
