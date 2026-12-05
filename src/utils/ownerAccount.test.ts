import { describe, expect, it } from 'vitest';
import { isOwnerAccount, OWNER_PROFILE_NAME } from './ownerAccount';

describe('isOwnerAccount', () => {
  it('matches the signed-in profile whose nickname is exactly 픽진', () => {
    expect(isOwnerAccount({ nickname: OWNER_PROFILE_NAME, isAnonymous: false })).toBe(true);
    expect(isOwnerAccount({ nickname: '  픽진  ', isAnonymous: false })).toBe(true);
    expect(isOwnerAccount({ nickname: '픽진'.normalize('NFD'), isAnonymous: false })).toBe(true);
  });

  it('does not unlock guests or any other nickname', () => {
    expect(isOwnerAccount(null)).toBe(false);
    expect(isOwnerAccount(undefined)).toBe(false);
    expect(isOwnerAccount({ nickname: '픽진', isAnonymous: true })).toBe(false);
    expect(isOwnerAccount({ nickname: '픽진님', isAnonymous: false })).toBe(false);
    expect(isOwnerAccount({ nickname: 'pickjin', isAnonymous: false })).toBe(false);
    expect(isOwnerAccount({ nickname: '', isAnonymous: false })).toBe(false);
    expect(isOwnerAccount({ isAnonymous: false })).toBe(false);
  });
});
