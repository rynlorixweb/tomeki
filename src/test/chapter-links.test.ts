import { describe, it, expect } from 'vitest';
import { parseChapterInput, sortChapterLinks, chapterName } from '@/lib/library-types';
describe('chapter link names', () => {
  it('accepts text like Special Edition and sorts it after numbers', () => {
    const sp = { ...parseChapterInput('Special Edition')! };
    expect(chapterName(sp)).toBe('Special Edition');
    const sorted = sortChapterLinks([sp, { chap: 2 }, { chap: 1 }]);
    expect(sorted.map(chapterName)).toEqual(['1', '2', 'Special Edition']);
  });
  it('rejects empty and negative', () => { expect(parseChapterInput(' ')).toBeUndefined(); expect(parseChapterInput('-1')).toBeUndefined(); });
});
