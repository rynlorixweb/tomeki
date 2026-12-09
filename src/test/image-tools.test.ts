import { describe, it, expect } from 'vitest';
import { coverTargetSize } from '@/lib/image-tools';
describe('cover sizing', () => {
 it('scales wide covers down to 360px keeping proportions', () => { expect(coverTargetSize(1200, 1800)).toEqual({ w: 360, h: 540 }); });
 it('never enlarges small covers', () => { expect(coverTargetSize(240, 360)).toEqual({ w: 240, h: 360 }); });
});
