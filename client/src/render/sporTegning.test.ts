import { describe, expect, it } from 'vitest';
import { bagside } from './sporTegning';

describe('tunnelåbninger', () => {
  it('nord og vest vender væk fra kameraet og ligger bag bjerget, øst og syd ses forfra', () => {
    expect([0, 1, 2, 3].map((s) => bagside(s as 0 | 1 | 2 | 3))).toEqual([true, false, false, true]);
  });
});
