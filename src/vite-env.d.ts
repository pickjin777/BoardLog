/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** GA4 measurement id (G-XXXX). Unset means no analytics request leaves the browser (FR-MEAS-01). */
  readonly VITE_GA_MEASUREMENT_ID?: string;
  /**
   * Public Google OAuth web client id. Unset leaves Google sign-in off (D-060).
   * Not a secret. Do not put a Firebase API key or a client secret here.
   */
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
  /** Native shell only. Unset or anything other than "true" keeps AdMob off. Also needs boardlog.monetization. */
  readonly VITE_ADMOB_ENABLED?: string;
  /** Native shell only. Unset or anything other than "true" keeps Play Billing off. Also needs boardlog.monetization. */
  readonly VITE_PLAY_BILLING_ENABLED?: string;
}

/** Inlined from android/gradle.properties `boardlog.monetization` (D-048). */
declare const __BOARDLOG_MONETIZATION_PACKAGE__: boolean;

declare module 'virtual:boardlog-titles-titleDe' {
  const titles: Record<string, string>;
  export default titles;
}
declare module 'virtual:boardlog-titles-titleFr' {
  const titles: Record<string, string>;
  export default titles;
}
declare module 'virtual:boardlog-titles-titleJa' {
  const titles: Record<string, string>;
  export default titles;
}
