import { describe, expect, it } from 'vitest';
import { pyntDybde, vognDybde } from './dybde';

describe('dybden', () => {
  it('et tog foran et træ tegnes foran træet, og bag et træ længere fremme', () => {
    expect(vognDybde(10, 10)).toBeGreaterThan(pyntDybde(9, 10));
    expect(vognDybde(10, 10)).toBeLessThan(pyntDybde(10, 11));
  });
});
