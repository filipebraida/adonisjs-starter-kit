import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

type Theme = "dark" | "light" | "system";

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  defaultTheme: Theme;
};

const initialState: ThemeProviderState = {
  theme: "system",
  setTheme: () => null,
  defaultTheme: "system",
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

// Blocked site data (a private window, a strict policy) makes localStorage
// throw; the page still mounts, with the default theme and no memory of it.
function readTheme(storageKey: string): Theme | null {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved === "dark" || saved === "light" || saved === "system"
      ? saved
      : null;
  } catch {
    return null;
  }
}

function writeTheme(storageKey: string, theme: Theme) {
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // The choice holds for this visit only.
  }
}

function createThemeStore(storageKey: string, defaultTheme: Theme) {
  let theme = readTheme(storageKey) ?? defaultTheme;
  const listeners = new Set<() => void>();

  return {
    get: () => theme,
    set(next: Theme) {
      theme = next;
      writeTheme(storageKey, next);
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The person's choice, or the system's while there is none. The first paint is
 * not this component's: a script in the page's head reads the same key and sets
 * the class before anything is drawn.
 */
export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "vite-ui-theme",
  ...props
}: ThemeProviderProps) {
  const [store] = useState(() => createThemeStore(storageKey, defaultTheme));
  // The server knows no choice: hydration starts from the default, as it did.
  const theme = useSyncExternalStore(
    store.subscribe,
    store.get,
    () => defaultTheme,
  );

  useEffect(() => {
    // The store's, not the render's, which is the default while hydrating.
    const chosen = store.get();
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = chosen === "system" ? system.matches : chosen === "dark";
      const root = window.document.documentElement;
      root.classList.toggle("dark", dark);
      root.classList.toggle("light", !dark);
    };

    apply();
    if (chosen !== "system") return;
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [store, theme]);

  const value = { theme, setTheme: store.set, defaultTheme };

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined)
    throw new Error("useTheme must be used within a ThemeProvider");

  return context;
};
