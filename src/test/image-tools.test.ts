import { describe, it, expect } from 'vitest';
import { coverTargetSize } from '@/lib/image-tools';
describe('cover sizing', () => {
 it('scales wide covers down to 600px keeping proportions', () => { expect(coverTargetSize(1200, 1800)).toEqual({ w: 600, h: 900 }); });
 it('never enlarges small covers', () => { expect(coverTargetSize(400, 600)).toEqual({ w: 400, h: 600 }); });
});
