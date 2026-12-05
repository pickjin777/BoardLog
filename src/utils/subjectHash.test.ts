import { describe, expect, it } from 'vitest';
import { sha256Hex, usageSubjectMaterial } from './subjectHash';

describe('usage subject hash', () => {
  it('is stable and not the raw subject', async () => {
    const material = usageSubjectMaterial('abc');
    expect(material).toBe('boardlog-usage-v1:abc');
    expect(await sha256Hex(material)).toBe('4ff85c4b4793576f7a23511615437b49891512f3689905af7b24ed1ce8d62a91');
    expect(await sha256Hex(material)).toHaveLength(64);
    expect(await sha256Hex(usageSubjectMaterial('abd'))).not.toBe(await sha256Hex(material));
  });
});
