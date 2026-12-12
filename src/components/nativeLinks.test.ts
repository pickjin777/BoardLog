import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The Android shell serves the bundled app for any path whose last part has no dot,
 * so `/privacy` or `/account-deletion/` would open the app's home screen instead of the page.
 * Links to static pages must name the file, like `/privacy.html`.
 */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

function brokenHrefs(source: string): string[] {
  const hrefs = [...source.matchAll(/href="(\/[^"#?]*)"/g)].map((match) => match[1]);
  return hrefs.filter((href) => href !== '/' && !/\.[a-z0-9]+$/i.test(href.split('/').pop() ?? ''));
}

describe('links to static pages', () => {
  it('names the file so the Android shell opens the page', () => {
    const broken = sourceFiles('src').flatMap((file) =>
      brokenHrefs(readFileSync(file, 'utf8')).map((href) => `${file}: ${href}`)
    );
    expect(broken).toEqual([]);
  });

  it('flags a folder address', () => {
    expect(brokenHrefs('<a href="/privacy">')).toEqual(['/privacy']);
    expect(brokenHrefs('<a href="/account-deletion/">')).toEqual(['/account-deletion/']);
    expect(brokenHrefs('<a href="/privacy.html">')).toEqual([]);
    expect(brokenHrefs('<a href="/">')).toEqual([]);
  });
});
