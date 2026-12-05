import { describe, expect, it } from 'vitest';
import { isOwnerAccount, OWNER_ACCOUNT_EMAIL } from './ownerAccount';

const owner = {
  email: OWNER_ACCOUNT_EMAIL,
  isAnonymous: false,
  authProvider: 'google',
  emailVerified: true
};

describe('isOwnerAccount', () => {
  it('matches only the verified Google mailbox', () => {
    expect(isOwnerAccount(owner)).toBe(true);
    expect(isOwnerAccount({ ...owner, email: '  Pickjin777@gmail.com  ' })).toBe(true);
    expect(isOwnerAccount({ ...owner, email: OWNER_ACCOUNT_EMAIL.normalize('NFD') })).toBe(true);
  });

  it('does not match a nickname, a guest, a legacy password, or another Google account', () => {
    expect(isOwnerAccount(null)).toBe(false);
    expect(isOwnerAccount(undefined)).toBe(false);
    expect(isOwnerAccount({ ...owner, isAnonymous: true })).toBe(false);
    expect(isOwnerAccount({ ...owner, authProvider: 'legacy' })).toBe(false);
    expect(isOwnerAccount({ ...owner, authProvider: undefined })).toBe(false);
    expect(isOwnerAccount({ nickname: '픽진', isAnonymous: false })).toBe(false);
    expect(isOwnerAccount({ ...owner, emailVerified: false })).toBe(false);
    expect(isOwnerAccount({ ...owner, emailVerified: undefined })).toBe(false);
    expect(isOwnerAccount({ ...owner, email: 'pickjin777@googlemail.com' })).toBe(false);
    expect(isOwnerAccount({ ...owner, email: undefined })).toBe(false);
    expect(isOwnerAccount({ ...owner, email: '' })).toBe(false);
  });
});
