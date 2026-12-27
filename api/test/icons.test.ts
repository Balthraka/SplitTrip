// Home-screen icon: the three head lines, a relative manifest, and clean PNGs of the right sizes. Reads files only.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '../web');
const page = readFileSync(join(web, 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(join(web, 'icons/manifest.webmanifest'), 'utf8'));

describe('home-screen icon', () => {
  it('the page head has the theme-color, apple-touch-icon and manifest lines, and the manifest start_url and scope are relative', () => {
    const head = page.slice(page.indexOf('<head>'), page.indexOf('</head>'));
    expect(head).toMatch(/<meta name="theme-color" content="#[0-9A-Fa-f]{6}">/);
    expect(head).toContain('<link rel="apple-touch-icon" href="icons/icon-180.png">');
    expect(head).toContain('<link rel="manifest" href="icons/manifest.webmanifest">');
    expect(manifest.start_url).toBe('../');
    expect(manifest.scope).toBe('../');
    for (const v of [manifest.start_url, manifest.scope, ...manifest.icons.map((i: any) => i.src)]) expect(v, v).not.toMatch(/^(\/|[a-z]+:)/i);
    expect(manifest.display).toBe('browser');
    expect(manifest.name).toBe('SplitTrip');
    expect(manifest.icons.map((i: any) => [i.sizes, i.purpose])).toEqual([['192x192', 'any maskable'], ['512x512', 'any maskable']]);
  });

  it('the PNGs are 180, 192 and 512 square with no text or EXIF chunks', () => {
    for (const n of [180, 192, 512]) {
      const b = readFileSync(join(web, `icons/icon-${n}.png`));
      expect(b.subarray(1, 4).toString()).toBe('PNG');
      expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([n, n]);
      const chunks: string[] = []; let i = 8;
      while (i < b.length) { chunks.push(b.subarray(i + 4, i + 8).toString()); i += 12 + b.readUInt32BE(i); }
      expect(chunks.filter(c => /^(tEXt|iTXt|zTXt|eXIf)$/.test(c))).toEqual([]);
    }
  });
});
