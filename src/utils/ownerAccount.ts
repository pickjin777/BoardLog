/**
 * Cosmetic preview for the app owner's device account.
 * Accounts live only on the device, so there is no server user id to pin.
 * The navbar shows this nickname for a signed-in account (`Navbar`), and that
 * is the name the owner asked to treat as theirs.
 * A guest never matches: the guest control shows "이 기기", not a nickname.
 */
export const OWNER_PROFILE_NAME = '픽진';

export function isOwnerAccount(user: { nickname?: string | null; isAnonymous?: boolean } | null | undefined): boolean {
  if (!user || user.isAnonymous) return false;
  return (user.nickname ?? '').normalize('NFC').trim() === OWNER_PROFILE_NAME;
}
