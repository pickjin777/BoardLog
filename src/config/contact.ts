/**
 * The owner set the public name and deletion mailbox on 2026-12-05.
 * These pages are part of the web build. They answer on the live site only after that build is deployed.
 */
export const CONTACT = {
  developerName: '진상두',
  email: 'pickjin777@gmail.com',
  privacyPolicyUrl: 'https://board-log.vercel.app/privacy',
  termsUrl: 'https://board-log.vercel.app/terms',
  accountDeletionUrl: 'https://board-log.vercel.app/account-deletion',
  websiteUrl: 'https://board-log.vercel.app'
} as const;

export interface ContactChannel {
  developerName: string;
  email: string;
  privacyPolicyUrl: string;
  termsUrl: string;
  accountDeletionUrl: string;
  websiteUrl: string;
}

/** A mailto or https link we can actually open. Empty placeholders stay closed. */
export function contactHref(contact: ContactChannel = CONTACT): string | null {
  const email = contact.email.trim();
  if (email) return `mailto:${email}`;
  const site = contact.websiteUrl.trim();
  if (/^https:\/\//i.test(site)) return site;
  return null;
}
