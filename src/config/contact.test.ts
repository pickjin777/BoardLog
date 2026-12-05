import { describe, expect, it } from 'vitest';
import { CONTACT, contactHref } from './contact';

describe('contact placeholders', () => {
  it('ships the owner name and deletion mailbox, and leaves page URLs empty', () => {
    expect(CONTACT.developerName).toBe('진상두');
    expect(CONTACT.email).toBe('pickjin777@gmail.com');
    expect(CONTACT.privacyPolicyUrl).toBe('https://board-log.vercel.app/privacy');
    expect(CONTACT.termsUrl).toBe('https://board-log.vercel.app/terms');
    expect(CONTACT.accountDeletionUrl).toBe('https://board-log.vercel.app/account-deletion');
    expect(CONTACT.websiteUrl).toBe('https://board-log.vercel.app');
    expect(contactHref()).toBe('mailto:pickjin777@gmail.com');
  });

  it('opens a mailto only after an email is set, and https for a site', () => {
    expect(contactHref({ ...CONTACT, email: ' owner@example.com ' })).toBe('mailto:owner@example.com');
    expect(contactHref({ ...CONTACT, email: '', websiteUrl: 'http://insecure.example' })).toBeNull();
    expect(contactHref({ ...CONTACT, email: '', websiteUrl: 'https://board.example/privacy' })).toBe(
      'https://board.example/privacy'
    );
  });
});
