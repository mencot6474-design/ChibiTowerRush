export type AppLang = 'en' | 'id';

export const LANG_STORAGE_KEY = 'ctr_combo_book_lang';

export function readStoredLang(): AppLang {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'id') return saved;
    }
  } catch {
    // ignore storage failures
  }
  return 'en';
}

export function writeStoredLang(lang: AppLang): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  } catch {
    // ignore storage failures
  }
}

export function tr(lang: AppLang, en: string, id: string): string {
  return lang === 'id' ? id : en;
}
