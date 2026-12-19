// Theme metadata for the Settings picker and live theme previews.
// The actual CSS custom properties live in src/index.css under [data-theme="…"].

export type ThemeMode = 'light' | 'dark';

export interface ThemeSwatches {
  paper: string;
  surface: string;
  surface2: string;
  ink: string;
  ink2: string;
  muted: string;
  lime: string;
  lime2: string;
  coral: string;
  sky: string;
  amber: string;
  line: string;
  contrast: string;
  contrastText: string;
  onAccent: string;
  sidebar: string;
}

export interface ThemeDefinition {
  id: string;
  mode: ThemeMode;
  name: string;
  description: string;
  swatches: ThemeSwatches;
}

export const THEME_STORAGE_KEY = 'queryfern.theme.v2';

export const THEMES: ThemeDefinition[] = [
  {
    id: "original",
    mode: "light",
    name: "Original Queryfern",
    description: "The warm paper, ink-green, and lime look Queryfern launched with.",
    swatches: {
      paper: "#f3f0e8",
      surface: "#fffdf8",
      surface2: "#faf7f0",
      ink: "#0e1b1a",
      ink2: "#17302c",
      muted: "#69706a",
      lime: "#d8f45b",
      lime2: "#c6e73f",
      coral: "#f56b4a",
      sky: "#6ab8f7",
      amber: "#e6a23c",
      line: "#e5e0d4",
      contrast: "#0e1b1a",
      contrastText: "#f7f4ea",
      onAccent: "#0e1b1a",
      sidebar: "#0e1b1a",
    },
  },
  {
    id: "solarized-light",
    mode: "light",
    name: "Solarized Light",
    description: "A precision-tuned low-contrast light palette with solarized blue accents.",
    swatches: {
      paper: "#eee8d5",
      surface: "#fdf6e3",
      surface2: "#f7f0dc",
      ink: "#073642",
      ink2: "#0a4a5a",
      muted: "#657b83",
      lime: "#268bd2",
      lime2: "#1a70ad",
      coral: "#cb4b16",
      sky: "#2aa198",
      amber: "#b58900",
      line: "#ddd6c1",
      contrast: "#002b36",
      contrastText: "#fdf6e3",
      onAccent: "#fdf6e3",
      sidebar: "#002b36",
    },
  },
  {
    id: "github-light",
    mode: "light",
    name: "GitHub Light",
    description: "Crisp white surfaces, slate text, and GitHub’s signature blue.",
    swatches: {
      paper: "#eef2f6",
      surface: "#ffffff",
      surface2: "#f6f8fa",
      ink: "#1f2328",
      ink2: "#2c333a",
      muted: "#59636e",
      lime: "#0969da",
      lime2: "#0550ae",
      coral: "#bc4c00",
      sky: "#218bff",
      amber: "#9a6700",
      line: "#d8dee4",
      contrast: "#24292f",
      contrastText: "#ffffff",
      onAccent: "#ffffff",
      sidebar: "#0d1117",
    },
  },
  {
    id: "catppuccin-latte",
    mode: "light",
    name: "Catppuccin Latte",
    description: "Soft pastel light surfaces with blue accents and a mocha-dark sidebar.",
    swatches: {
      paper: "#e6e9ef",
      surface: "#eff1f5",
      surface2: "#e8ebf2",
      ink: "#4c4f69",
      ink2: "#5c5f77",
      muted: "#6c6f85",
      lime: "#1e66f5",
      lime2: "#1651cc",
      coral: "#fe640b",
      sky: "#04a5e5",
      amber: "#df8e1d",
      line: "#ccd0da",
      contrast: "#232634",
      contrastText: "#eff1f5",
      onAccent: "#eff1f5",
      sidebar: "#1e1e2e",
    },
  },
  {
    id: "rose-pine-dawn",
    mode: "light",
    name: "Rosé Pine Dawn",
    description: "Warm rose-paper surfaces with iris purple, rose, and foam accents.",
    swatches: {
      paper: "#f2e9e1",
      surface: "#fffaf3",
      surface2: "#f7efe7",
      ink: "#575279",
      ink2: "#4f4a6e",
      muted: "#797593",
      lime: "#907aa9",
      lime2: "#7b6597",
      coral: "#d7827e",
      sky: "#56949f",
      amber: "#ea9d34",
      line: "#dfdad9",
      contrast: "#232136",
      contrastText: "#f4f0f8",
      onAccent: "#fffaf3",
      sidebar: "#191724",
    },
  },
  {
    id: "queryfern-dark",
    mode: "dark",
    name: "Original Queryfern Dark",
    description: "Queryfern’s ink-green world after dark, with lime and coral highlights.",
    swatches: {
      paper: "#0d1716",
      surface: "#132220",
      surface2: "#182b28",
      ink: "#f2f4ec",
      ink2: "#dde5dc",
      muted: "#96a79f",
      lime: "#d8f45b",
      lime2: "#c6e73f",
      coral: "#ff8060",
      sky: "#6ab8f7",
      amber: "#f0b654",
      line: "#233a36",
      contrast: "#08110f",
      contrastText: "#f7f4ea",
      onAccent: "#0e1b1a",
      sidebar: "#0a1413",
    },
  },
  {
    id: "dracula",
    mode: "dark",
    name: "Dracula",
    description: "The classic purple-and-pink dark palette on a deep charcoal background.",
    swatches: {
      paper: "#1d1e27",
      surface: "#282a36",
      surface2: "#303341",
      ink: "#f8f8f2",
      ink2: "#e6e6f0",
      muted: "#b6b9d0",
      lime: "#bd93f9",
      lime2: "#aa7df4",
      coral: "#ff79c6",
      sky: "#8be9fd",
      amber: "#ffb86c",
      line: "#44475a",
      contrast: "#14151c",
      contrastText: "#f8f8f2",
      onAccent: "#1d1e27",
      sidebar: "#171821",
    },
  },
  {
    id: "monokai",
    mode: "dark",
    name: "Monokai",
    description: "The editor classic: green, pink, blue, and yellow on warm charcoal.",
    swatches: {
      paper: "#1b1c17",
      surface: "#272822",
      surface2: "#2f3029",
      ink: "#f8f8f2",
      ink2: "#e4e4dc",
      muted: "#b8b9ab",
      lime: "#a6e22e",
      lime2: "#8fca1d",
      coral: "#fd971f",
      sky: "#66d9ef",
      amber: "#e6db74",
      line: "#44453c",
      contrast: "#141510",
      contrastText: "#f8f8f2",
      onAccent: "#1b1c17",
      sidebar: "#141510",
    },
  },
  {
    id: "nord",
    mode: "dark",
    name: "Nord",
    description: "Arctic blue-grey surfaces with frost cyan, aurora green, and muted warmth.",
    swatches: {
      paper: "#242933",
      surface: "#2e3440",
      surface2: "#353c4a",
      ink: "#eceff4",
      ink2: "#e0e5ee",
      muted: "#a9b4c6",
      lime: "#88c0d0",
      lime2: "#72afc0",
      coral: "#d08770",
      sky: "#81a1c1",
      amber: "#ebcb8b",
      line: "#434c5e",
      contrast: "#1b212a",
      contrastText: "#eceff4",
      onAccent: "#1b222c",
      sidebar: "#1b212a",
    },
  },
  {
    id: "one-dark",
    mode: "dark",
    name: "One Dark",
    description: "Atom’s balanced dark theme with blue, green, purple, and soft red.",
    swatches: {
      paper: "#21252b",
      surface: "#282c34",
      surface2: "#2c313a",
      ink: "#d7dae0",
      ink2: "#c8ccd4",
      muted: "#9da5b4",
      lime: "#61afef",
      lime2: "#4e9ddb",
      coral: "#e06c75",
      sky: "#56b6c2",
      amber: "#e5c07b",
      line: "#3a404b",
      contrast: "#181b20",
      contrastText: "#e6e9ef",
      onAccent: "#1b1f27",
      sidebar: "#1a1d23",
    },
  },
];

export interface ThemePrefs {
  mode: ThemeMode;
  light: string;
  dark: string;
}

export const DEFAULT_THEME_PREFS: ThemePrefs = {
  mode: 'light',
  light: 'original',
  dark: 'queryfern-dark',
};

export function themeById(id: string | null | undefined): ThemeDefinition | undefined {
  return THEMES.find((theme) => theme.id === id);
}

export function themesForMode(mode: ThemeMode): ThemeDefinition[] {
  return THEMES.filter((theme) => theme.mode === mode);
}

export function normalizeThemePrefs(raw: unknown): ThemePrefs {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<ThemePrefs>;
  const mode: ThemeMode = value.mode === 'dark' ? 'dark' : 'light';
  const light = themeById(value.light)?.mode === 'light' ? (value.light as string) : DEFAULT_THEME_PREFS.light;
  const dark = themeById(value.dark)?.mode === 'dark' ? (value.dark as string) : DEFAULT_THEME_PREFS.dark;
  return { mode, light, dark };
}

export function activeThemeId(prefs: ThemePrefs): string {
  return prefs.mode === 'dark' ? prefs.dark : prefs.light;
}

export function readThemePrefs(): ThemePrefs {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THEME_PREFS };
    return normalizeThemePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_THEME_PREFS };
  }
}

/** Applies the active theme to <html>; theme variables cascade to every Tailwind token. */
export function applyThemePrefs(prefs: ThemePrefs): void {
  const id = activeThemeId(prefs);
  const root = document.documentElement;
  root.dataset.theme = id;
  root.dataset.mode = prefs.mode;
  root.style.colorScheme = prefs.mode;
}
