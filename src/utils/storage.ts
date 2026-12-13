import type { AppSettings } from '../types/letter';
import { sanitizeExternalUrl } from './sanitize';

const SETTINGS_KEY = 'postscript_v1_settings';
const LEGACY_KEYS = [
  'postscript_v1_letters',
  'postscript_v1_passages',
  'postscript_v1_initialized',
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  paperStyle: 'cream',
  fontSize: 'medium',
  editorFont: 'serif',
  showDropCaps: true,
  siteBaseUrl: '',
  recipientLabel: 'Neonate',
};

export function validateAndNormalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const r = raw as Record<string, unknown>;

  return {
    theme: r.theme === 'light' ? 'light' : 'dark',
    paperStyle: r.paperStyle === 'dark' ? 'dark' : 'cream',
    fontSize:
      r.fontSize === 'small' || r.fontSize === 'large' ? r.fontSize : 'medium',
    editorFont:
      r.editorFont === 'sans' || r.editorFont === 'mono' ? r.editorFont : 'serif',
    showDropCaps: typeof r.showDropCaps === 'boolean' ? r.showDropCaps : true,
    siteBaseUrl:
      typeof r.siteBaseUrl === 'string'
        ? sanitizeExternalUrl(r.siteBaseUrl)
        : '',
    recipientLabel:
      typeof r.recipientLabel === 'string' && r.recipientLabel.trim()
        ? r.recipientLabel.trim().slice(0, 40)
        : 'Neonate',
  };
}

export function loadSettings(): AppSettings {
  try {
    for (const key of LEGACY_KEYS) {
      localStorage.removeItem(key);
    }
    const rawSettings = localStorage.getItem(SETTINGS_KEY);
    if (!rawSettings) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
      return { ...DEFAULT_SETTINGS };
    }
    return validateAndNormalizeSettings(JSON.parse(rawSettings));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): string | null {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return null;
  } catch (err) {
    return err instanceof Error
      ? `Unable to save preferences: ${err.message}`
      : 'Unable to save preferences.';
  }
}
