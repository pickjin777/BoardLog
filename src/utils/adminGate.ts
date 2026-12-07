/** Path of the unlisted admin screen. Not linked from the app navigation. */
export function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname === '/admin/';
}

export type AdminMode = 'boot' | 'checking' | 'locked' | 'workshop' | 'server';

/**
 * Server confirmation wins when Supabase is configured.
 * The device owner flag opens the local catalog workshop only when it is not.
 */
export function adminMode(input: {
  authReady: boolean;
  serverConfigured: boolean;
  ownerOnDevice: boolean;
  serverConfirmed: boolean | null;
}): AdminMode {
  if (!input.authReady) return 'boot';
  if (!input.serverConfigured) return input.ownerOnDevice ? 'workshop' : 'locked';
  if (input.serverConfirmed === null) return 'checking';
  if (input.serverConfirmed) return 'server';
  return 'locked';
}
