/**
 * Public contact for the settings screen and the public legal routes.
 * The street address and email stay here and in docs/legal, not in other features.
 * These pages are part of the web build. They answer on the live site only after that build is deployed.
 */
export const CONTACT = {
  developerName: '진상두',
  businessName: '픽진',
  email: 'pickjin777@gmail.com',
  address: '경기도 군포시 번영로 314 4층 공유오피스1호',
  privacyPolicyUrl: 'https://boardlog-app.vercel.app/privacy',
  termsUrl: 'https://boardlog-app.vercel.app/terms',
  accountDeletionUrl: 'https://boardlog-app.vercel.app/account-deletion',
  websiteUrl: 'https://boardlog-app.vercel.app'
} as const;

export interface ContactChannel {
  developerName: string;
  businessName: string;
  email: string;
  address: string;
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
