import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { head, plainText, robots, sitemap, siteUrl } from '../seo';
import { pages, type Path } from '../src/data/pages';

const all = Object.entries(pages) as [Path, (typeof pages)[Path]][];

describe('page tags', () => {
  it('cover every route in the app', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    // a redirect is not a page, so it needs no tags
    const routes = [...app.matchAll(/path: '([^'*]+)'(?!, loader: \(\) => redirect)/g)].map(m => '/' + m[1]);
    expect(Object.keys(pages).sort()).toEqual(['/', ...routes].sort());
  });

  it('are unique and fit in a search result', () => {
    expect(new Set(all.map(([, p]) => p.title)).size).toBe(all.length);
    expect(new Set(all.map(([, p]) => p.description)).size).toBe(all.length);
    for (const [path, p] of all) {
      expect(p.title.length, path).toBeLessThanOrEqual(65);
      expect(p.description.length, path).toBeGreaterThan(70);
      expect(p.description.length, path).toBeLessThanOrEqual(160);
    }
  });

  it('point to a 1200 by 630 picture that chat apps will load', () => {
    for (const [path, p] of all) {
      const png = readFileSync('public' + p.image);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], path).toEqual([1200, 630]);
      expect(statSync('public' + p.image).size, path).toBeLessThan(600_000);
    }
  });

  it('use full addresses once the site has one', () => {
    const tags = head('/check', 'https://example.com');
    expect(tags).toContain('<link rel="canonical" href="https://example.com/check" />');
    expect(tags).toContain('content="https://example.com/share/check.png"');
    expect(tags).not.toContain('ld+json');
    expect(head('/', 'https://example.com')).toContain('"@type":"WebSite"');
    expect(head('/', '')).not.toMatch(/canonical|og:url|ld\+json/);
  });
});

describe('files for search engines', () => {
  it('list every page', () => {
    expect(sitemap('https://example.com').match(/<loc>/g)).toHaveLength(all.length);
    expect(robots('https://example.com')).toContain('Sitemap: https://example.com/sitemap.xml');
    expect(robots('')).not.toContain('Sitemap');
  });

  it('take the address from SITE_URL and stop a live build without one', () => {
    expect(siteUrl({ SITE_URL: 'https://example.com/' })).toBe('https://example.com');
    expect(siteUrl({})).toBe('');
    expect(() => siteUrl({ WORKERS_CI: '1' })).toThrow('SITE_URL');
  });

  it('give every page a heading and links to the others without JavaScript', () => {
    for (const [path, p] of all) {
      const text = plainText(path);
      expect(text, path).toContain(`<h1>${p.title}</h1>`);
      expect(text.match(/<a href=/g), path).toHaveLength(all.length - 1);
      expect(text, path).not.toContain(`href="${path}"`);
    }
  });
});
