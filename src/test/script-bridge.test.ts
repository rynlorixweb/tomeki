import { describe, it, expect } from 'vitest';
import { parseScriptMessage } from '@/lib/script-bridge';

const tiny = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const ok = (extra: Record<string, unknown>) => ({ type: 'tomeki:add', v: 1, ...extra });

describe('script bridge', () => {
  it('accepts a well-formed message and tidies the text', () => {
    expect(parseScriptMessage(ok({ name: '  Rental   Okaa-san ', author: 'Chiyoda Ao', url: 'https://nhentai.net/g/571168/', cover: tiny, mature: true })))
      .toEqual({ name: 'Rental Okaa-san', author: 'Chiyoda Ao', url: 'https://nhentai.net/g/571168/', cover: tiny, mature: true });
  });
  it('ignores other messages, versions and non-objects', () => {
    expect(parseScriptMessage(null)).toBeNull();
    expect(parseScriptMessage('hello')).toBeNull();
    expect(parseScriptMessage({ type: 'other', v: 1, name: 'x' })).toBeNull();
    expect(parseScriptMessage({ type: 'tomeki:add', v: 2, name: 'x' })).toBeNull();
    expect(parseScriptMessage(ok({}))).toBeNull();
  });
  it('drops unsafe links and anything that is not a small raster image', () => {
    expect(parseScriptMessage(ok({ name: 'A', url: 'javascript:alert(1)' }))).toEqual({ name: 'A' });
    expect(parseScriptMessage(ok({ name: 'A', cover: 'data:image/svg+xml;base64,PHN2Zz4=' }))).toEqual({ name: 'A' });
    expect(parseScriptMessage(ok({ name: 'A', cover: 'https://example.com/c.png' }))).toEqual({ name: 'A' });
    expect(parseScriptMessage(ok({ name: 'A', cover: 'data:image/png;base64,' + 'A'.repeat(900_001) }))).toEqual({ name: 'A' });
  });
  it('accepts gallery tags but rejects oversized or malformed entries', () => {
    expect(parseScriptMessage(ok({ name:'Title', tags:['romance','big breasts','romance',12,null,'   '] }))).toEqual({name:'Title',tags:['romance','big breasts']});
    expect(parseScriptMessage(ok({name:'Title',tags:'not-an-array'}))).toEqual({name:'Title'});
  });
  it('caps long text and only trusts mature when it is exactly true', () => {
    const out = parseScriptMessage(ok({ name: 'x'.repeat(500), mature: 'yes' }))!;
    expect(out.name).toHaveLength(200);
    expect(out.mature).toBeUndefined();
  });
});
