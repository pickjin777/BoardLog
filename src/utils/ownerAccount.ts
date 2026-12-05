import { normalizeEmail } from './googleIdentity';

/**
 * Cosmetic preview for one verified Google account.
 * A nickname is not an identity: anyone could type it. The address has to come
 * from Google sign-in with `email_verified`, and it has to be this mailbox.
 * A guest, a legacy device password, or a different Google account does not match.
 */
export const OWNER_ACCOUNT_EMAIL = 'pickjin777@gmail.com';

export function isOwnerAccount(
  user:
    | {
        email?: string | null;
        /** Ignored. A display name is not an account. */
        nickname?: string | null;
        isAnonymous?: boolean;
        authProvider?: string | null;
        emailVerified?: boolean | null;
      }
    | null
    | undefined
): boolean {
  if (!user || user.isAnonymous) return false;
  if (user.authProvider !== 'google' || user.emailVerified !== true) return false;
  return normalizeEmail(user.email ?? '') === OWNER_ACCOUNT_EMAIL;
}
