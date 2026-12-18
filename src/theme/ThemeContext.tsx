import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  applyThemeToDocument,
  getThemeDefinition,
  persistTheme,
  resolveStoredTheme,
  type ThemeDefinition,
  type ThemeId,
} from './themes';

export interface ThemeContextValue {
  themeId: ThemeId;
  theme: ThemeDefinition;
  setTheme: (nextThemeId: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    const initial = resolveStoredTheme();
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  const setTheme = useCallback((nextThemeId: ThemeId) => {
    persistTheme(nextThemeId);
    applyThemeToDocument(nextThemeId);
    setThemeId(nextThemeId);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      theme: getThemeDefinition(themeId),
      setTheme,
    }),
    [themeId, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    const fallbackId = resolveStoredTheme();
    return {
      themeId: fallbackId,
      theme: getThemeDefinition(fallbackId),
      setTheme: (nextThemeId: ThemeId) => {
        persistTheme(nextThemeId);
        applyThemeToDocument(nextThemeId);
      },
    };
  }
  return ctx;
}
