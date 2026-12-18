export type ThemeId =
  | 'graphite-matte'
  | 'neon-pink'
  | 'obsidian-volt'
  | 'midnight-cobalt'
  | 'carbon-ember'
  | 'nordic-frost'
  | 'sand-terracotta';

export type ThemeMode = 'dark' | 'light';

export interface ThemePreviewPalette {
  appBg: string;
  surfaceBg: string;
  elevatedBg: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentContrast: string;
}

export interface ThemeChartPalette {
  series: readonly [string, string, string, string, string];
  grid: string;
  axis: string;
  reference: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  mode: ThemeMode;
  themeColor: string;
  nameKey: string;
  descriptionKey: string;
  preview: ThemePreviewPalette;
  chart: ThemeChartPalette;
}

export const THEME_STORAGE_KEY = 'winpronex_theme';
export const DEFAULT_THEME_ID: ThemeId = 'graphite-matte';

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: 'graphite-matte',
    mode: 'dark',
    themeColor: '#0d1117',
    nameKey: 'themes.items.graphiteMatte.name',
    descriptionKey: 'themes.items.graphiteMatte.description',
    preview: {
      appBg: '#0d1117',
      surfaceBg: '#161b22',
      elevatedBg: '#21262d',
      border: '#30363d',
      textPrimary: '#e6edf3',
      textSecondary: '#8d96a0',
      accent: '#f0f6fc',
      accentContrast: '#0d1117',
    },
    chart: {
      series: ['#58a6ff', '#e3b341', '#bc8cff', '#39c5cf', '#f781b0'],
      grid: '#262c36',
      axis: '#8d96a0',
      reference: '#484f58',
      tooltipBg: '#161b22',
      tooltipBorder: '#30363d',
      tooltipText: '#e6edf3',
    },
  },
  {
    id: 'neon-pink',
    mode: 'dark',
    themeColor: '#0b0a0f',
    nameKey: 'themes.items.neonPink.name',
    descriptionKey: 'themes.items.neonPink.description',
    preview: {
      appBg: '#0b0a0f',
      surfaceBg: '#14121b',
      elevatedBg: '#1e1a29',
      border: '#2f263d',
      textPrimary: '#f5eff3',
      textSecondary: '#b09fb0',
      accent: '#ff3b9a',
      accentContrast: '#0b0a0f',
    },
    chart: {
      series: ['#ff3b9a', '#60a5fa', '#fbbf24', '#c084fc', '#2dd4bf'],
      grid: '#282135',
      axis: '#b09fb0',
      reference: '#55466b',
      tooltipBg: '#14121b',
      tooltipBorder: '#3a2f4d',
      tooltipText: '#f5eff3',
    },
  },
  {
    id: 'obsidian-volt',
    mode: 'dark',
    themeColor: '#090a0d',
    nameKey: 'themes.items.obsidianVolt.name',
    descriptionKey: 'themes.items.obsidianVolt.description',
    preview: {
      appBg: '#090a0d',
      surfaceBg: '#13151b',
      elevatedBg: '#1c1f28',
      border: '#262a36',
      textPrimary: '#f5f7fa',
      textSecondary: '#b4bccb',
      accent: '#c8ff2e',
      accentContrast: '#090a0d',
    },
    chart: {
      series: ['#c8ff2e', '#38bdf8', '#a78bfa', '#f59e0b', '#22d3ee'],
      grid: '#242834',
      axis: '#94a3b8',
      reference: '#4b5563',
      tooltipBg: '#13151b',
      tooltipBorder: '#2f3545',
      tooltipText: '#f5f7fa',
    },
  },
  {
    id: 'midnight-cobalt',
    mode: 'dark',
    themeColor: '#050a18',
    nameKey: 'themes.items.midnightCobalt.name',
    descriptionKey: 'themes.items.midnightCobalt.description',
    preview: {
      appBg: '#050a18',
      surfaceBg: '#0c1529',
      elevatedBg: '#14213d',
      border: '#1e3156',
      textPrimary: '#f0f6ff',
      textSecondary: '#a5b8d9',
      accent: '#38bdf8',
      accentContrast: '#04101f',
    },
    chart: {
      series: ['#38bdf8', '#818cf8', '#f59e0b', '#c084fc', '#2dd4bf'],
      grid: '#1a2a4a',
      axis: '#93a8cb',
      reference: '#3b537e',
      tooltipBg: '#0c1529',
      tooltipBorder: '#243a66',
      tooltipText: '#f0f6ff',
    },
  },
  {
    id: 'carbon-ember',
    mode: 'dark',
    themeColor: '#100d0b',
    nameKey: 'themes.items.carbonEmber.name',
    descriptionKey: 'themes.items.carbonEmber.description',
    preview: {
      appBg: '#100d0b',
      surfaceBg: '#1a1512',
      elevatedBg: '#261f1b',
      border: '#362c26',
      textPrimary: '#faf6f2',
      textSecondary: '#c8bbb0',
      accent: '#f97316',
      accentContrast: '#140b05',
    },
    chart: {
      series: ['#f97316', '#38bdf8', '#fbbf24', '#a78bfa', '#22d3ee'],
      grid: '#2f2621',
      axis: '#b3a396',
      reference: '#5c4d43',
      tooltipBg: '#1a1512',
      tooltipBorder: '#433730',
      tooltipText: '#faf6f2',
    },
  },
  {
    id: 'nordic-frost',
    mode: 'light',
    themeColor: '#f1f5f9',
    nameKey: 'themes.items.nordicFrost.name',
    descriptionKey: 'themes.items.nordicFrost.description',
    preview: {
      appBg: '#f1f5f9',
      surfaceBg: '#ffffff',
      elevatedBg: '#e2e8f0',
      border: '#cbd5e1',
      textPrimary: '#0f172a',
      textSecondary: '#334155',
      accent: '#4f46e5',
      accentContrast: '#ffffff',
    },
    chart: {
      series: ['#4f46e5', '#0284c7', '#d97706', '#9333ea', '#0891b2'],
      grid: '#e2e8f0',
      axis: '#475569',
      reference: '#94a3b8',
      tooltipBg: '#ffffff',
      tooltipBorder: '#cbd5e1',
      tooltipText: '#0f172a',
    },
  },
  {
    id: 'sand-terracotta',
    mode: 'light',
    themeColor: '#f5efe6',
    nameKey: 'themes.items.sandTerracotta.name',
    descriptionKey: 'themes.items.sandTerracotta.description',
    preview: {
      appBg: '#f5efe6',
      surfaceBg: '#fffdf9',
      elevatedBg: '#ebe1d3',
      border: '#d8cab8',
      textPrimary: '#231c17',
      textSecondary: '#54463b',
      accent: '#c2552d',
      accentContrast: '#fffdf9',
    },
    chart: {
      series: ['#c2552d', '#2563eb', '#b45309', '#7c3aed', '#0e7490'],
      grid: '#e4d8c8',
      axis: '#5c4e43',
      reference: '#a49382',
      tooltipBg: '#fffdf9',
      tooltipBorder: '#d8cab8',
      tooltipText: '#231c17',
    },
  },
];

export const VALID_THEME_IDS: ReadonlySet<string> = new Set(THEMES.map((t) => t.id));

export function isValidThemeId(value: string | null | undefined): value is ThemeId {
  return typeof value === 'string' && VALID_THEME_IDS.has(value);
}

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function resolveStoredTheme(): ThemeId {
  if (typeof window === 'undefined') {
    return DEFAULT_THEME_ID;
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeId(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_THEME_ID;
}

export function persistTheme(themeId: ThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage access errors
  }
}

export function applyThemeToDocument(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const def = getThemeDefinition(themeId);
  document.documentElement.dataset.theme = def.id;
  document.documentElement.style.colorScheme = def.mode;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', def.themeColor);
}
