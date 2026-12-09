// @vitest-environment node

import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';

const script = readFileSync(new URL('../../public/tomeki.user.js', import.meta.url), 'utf8');

describe('Add to Tomeki browser helper', () => {
  it('remains valid JavaScript and uses the current gallery API', () => {
    expect(() => new Script(script)).not.toThrow();
    expect(script).toContain("fetch('/api/v2/galleries/' + id");
    expect(script).toContain("credentials: 'same-origin'");
    expect(script).toContain("tags.filter(t => t.type === 'artist'");
  });

  it('opens the app before awaiting gallery data to avoid blocked popups', () => {
    const start = script.indexOf('async function addToTomeki');
    const open = script.indexOf('const win = window.open', start);
    const work = script.indexOf('const payload = (async () =>', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(open).toBeGreaterThan(start);
    expect(work).toBeGreaterThan(open);
  });
});
