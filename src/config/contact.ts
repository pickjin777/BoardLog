/**
 * The owner set the public name and deletion mailbox on 2026-12-05.
 * A public page for the privacy policy and terms is not posted yet, so those URLs stay empty.
 */
export const CONTACT = {
  developerName: '진상두',
  email: 'pickjin777@gmail.com',
  privacyPolicyUrl: '',
  termsUrl: '',
  accountDeletionUrl: '',
  websiteUrl: ''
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
