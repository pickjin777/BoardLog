import { describe, expect, it } from 'vitest';
import { adminMode, isAdminPath } from './adminGate';

describe('admin gate', () => {
  it('matches only the unlisted path', () => {
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/admin/')).toBe(true);
    expect(isAdminPath('/')).toBe(false);
    expect(isAdminPath('/admin/extra')).toBe(false);
    expect(isAdminPath('/Admin')).toBe(false);
  });

  it('fails closed when a server is configured', () => {
    expect(adminMode({ authReady: false, serverConfigured: false, ownerOnDevice: true, serverConfirmed: true })).toBe(
      'boot'
    );
    expect(adminMode({ authReady: true, serverConfigured: false, ownerOnDevice: true, serverConfirmed: null })).toBe(
      'workshop'
    );
    expect(adminMode({ authReady: true, serverConfigured: false, ownerOnDevice: false, serverConfirmed: null })).toBe(
      'locked'
    );
    expect(adminMode({ authReady: true, serverConfigured: true, ownerOnDevice: true, serverConfirmed: null })).toBe(
      'checking'
    );
    expect(adminMode({ authReady: true, serverConfigured: true, ownerOnDevice: false, serverConfirmed: true })).toBe(
      'server'
    );
    expect(adminMode({ authReady: true, serverConfigured: true, ownerOnDevice: true, serverConfirmed: false })).toBe(
      'locked'
    );
  });
});
