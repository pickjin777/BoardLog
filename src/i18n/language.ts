/** Current UI language. Kept separate so formatters can read it without importing storage. */
let language = 'ko';

export function getLanguage(): string {
  return language;
}

export function setLanguage(code: string): void {
  language = code;
}
