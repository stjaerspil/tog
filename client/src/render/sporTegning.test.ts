import { describe, expect, it } from 'vitest';
import { bagside } from './sporTegning';

describe('tunnelåbninger', () => {
  it('nord og vest vender væk fra kameraet og ligger bag bjerget, øst og syd ses forfra', () => {
    expect([0, 2, 4, 6].map((s) => bagside(s as 0 | 2 | 4 | 6))).toEqual([true, false, false, true]);
  });
});
