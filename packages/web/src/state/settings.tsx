import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { AppSettings, ScoringWeights } from '../types';

const STORAGE_KEY = 'zdc.settings.v1';

export const DEFAULT_SETTINGS: AppSettings = {
  reducedMotion: false,
  humorEnabled: true,
  liveFeedsEnabled: false,
  scoringWeights: {
    exploitation: 30,
    epss: 18,
    cvss: 14,
    asset: 16,
    exposure: 14,
    remediation: 4,
    controls: 4,
  },
};

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (update: Partial<AppSettings>) => void;
  updateWeight: (key: keyof ScoringWeights, value: number) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function safeNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(1_000, value) : fallback;
}

function readSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<AppSettings>;
    const weights = parsed.scoringWeights ?? DEFAULT_SETTINGS.scoringWeights;
    return {
      reducedMotion: typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
      humorEnabled: typeof parsed.humorEnabled === 'boolean' ? parsed.humorEnabled : DEFAULT_SETTINGS.humorEnabled,
      liveFeedsEnabled: typeof parsed.liveFeedsEnabled === 'boolean' ? parsed.liveFeedsEnabled : DEFAULT_SETTINGS.liveFeedsEnabled,
      scoringWeights: {
        exploitation: safeNumber(weights.exploitation, DEFAULT_SETTINGS.scoringWeights.exploitation),
        epss: safeNumber(weights.epss, DEFAULT_SETTINGS.scoringWeights.epss),
        cvss: safeNumber(weights.cvss, DEFAULT_SETTINGS.scoringWeights.cvss),
        asset: safeNumber(weights.asset, DEFAULT_SETTINGS.scoringWeights.asset),
        exposure: safeNumber(weights.exposure, DEFAULT_SETTINGS.scoringWeights.exposure),
        remediation: safeNumber(weights.remediation, DEFAULT_SETTINGS.scoringWeights.remediation),
        controls: safeNumber(weights.controls, DEFAULT_SETTINGS.scoringWeights.controls),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(readSettings);
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    document.documentElement.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';
  }, [settings]);

  const updateSettings = useCallback((update: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...update }));
  }, []);
  const updateWeight = useCallback((key: keyof ScoringWeights, value: number) => {
    setSettings((current) => ({
      ...current,
      scoringWeights: { ...current.scoringWeights, [key]: Math.max(0, Number.isFinite(value) ? value : 0) },
    }));
  }, []);
  const resetSettings = useCallback(() => setSettings(DEFAULT_SETTINGS), []);
  const value = useMemo(() => ({ settings, updateSettings, updateWeight, resetSettings }), [settings, updateSettings, updateWeight, resetSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used within SettingsProvider');
  return value;
}

export function useMotionAllowed() {
  const systemReducedMotion = useReducedMotion();
  const { settings } = useSettings();
  return !settings.reducedMotion && !systemReducedMotion;
}
