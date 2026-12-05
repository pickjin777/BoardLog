import { describe, expect, it } from 'vitest';
import { supabasePublicConfig } from './supabasePublic';

describe('supabase public config', () => {
  it('stays off unless both values are a usable url and key', () => {
    expect(supabasePublicConfig({ url: '', anonKey: '' })).toBeNull();
    expect(supabasePublicConfig({ url: 'https://example.supabase.co', anonKey: '   ' })).toBeNull();
    expect(supabasePublicConfig({ url: 'not a url', anonKey: 'anon-key-value' })).toBeNull();
    expect(supabasePublicConfig({ url: 'http://example.com', anonKey: 'anon-key-value' })).toBeNull();
    expect(supabasePublicConfig({ url: 'https://example.supabase.co/', anonKey: ' anon-key-value ' })).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'anon-key-value'
    });
    expect(supabasePublicConfig({ url: 'http://127.0.0.1:54321', anonKey: 'local-anon' })).toEqual({
      url: 'http://127.0.0.1:54321',
      anonKey: 'local-anon'
    });
    expect(supabasePublicConfig({ url: 'http://localhost:54321/', anonKey: 'local-anon' })?.url).toBe(
      'http://localhost:54321'
    );
  });
});
