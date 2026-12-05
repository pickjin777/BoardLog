import { translate } from '../i18n/translate';

export type StoragePlace = 'browser' | 'device';

/** Installed shells, and Android or Windows, talk about the device rather than a browser. */
export function storagePlace(native: boolean, userAgent: string): StoragePlace {
  if (native) return 'device';
  if (/Electron/i.test(userAgent)) return 'device';
  if (/Android/i.test(userAgent)) return 'device';
  if (/Windows/i.test(userAgent)) return 'device';
  return 'browser';
}

export function localStorageNoticeText(place: StoragePlace): { lead: string; rest: string } {
  if (place === 'device') {
    return { lead: translate('storageNotice.deviceLead'), rest: translate('storageNotice.deviceRest') };
  }
  return { lead: translate('storageNotice.browserLead'), rest: translate('storageNotice.browserRest') };
}

export function recordStorageSentence(place: StoragePlace): string {
  return translate(place === 'device' ? 'storageNotice.recordDevice' : 'storageNotice.recordBrowser');
}

export function recordLossSentence(place: StoragePlace): string {
  return translate(place === 'device' ? 'storageNotice.lossDevice' : 'storageNotice.lossBrowser');
}
