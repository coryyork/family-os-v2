import { createContext, useContext, useEffect, useState } from "react";

export type Theme = "light" | "dark" | "ocean" | "forest" | "sunset" | "midnight";
export type FontFamily = "sans" | "serif" | "mono";
export type Density = "compact" | "default" | "comfortable";
export type BorderRadius = "none" | "small" | "medium" | "large";

export interface UIPreferences {
  theme: Theme;
  fontFamily: FontFamily;
  density: Density;
  accentColor?: string;
  borderRadius: BorderRadius;
  animations: boolean;
}

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultPreferences?: Partial<UIPreferences>;
  storageKey?: string;
};

type ThemeProviderState = {
  preferences: UIPreferences;
  setPreferences: (preferences: Partial<UIPreferences>) => void;
  setTheme: (theme: Theme) => void; // Backward compatibility
  theme: Theme; // Backward compatibility
};

const defaultUIPreferences: UIPreferences = {
  theme: "light",
  fontFamily: "sans",
  density: "default",
  borderRadius: "medium",
  animations: true,
};

const initialState: ThemeProviderState = {
  preferences: defaultUIPreferences,
  setPreferences: () => null,
  setTheme: () => null,
  theme: "light",
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

// Map density to CSS variables
const densityMap = {
  compact: { spacing: "0.15rem", fontSize: "0.875rem" },
  default: { spacing: "0.25rem", fontSize: "1rem" },
  comfortable: { spacing: "0.375rem", fontSize: "1.125rem" },
};

// Map border radius to CSS variables
const borderRadiusMap = {
  none: "0rem",
  small: "0.25rem",
  medium: "0.5rem",
  large: "0.75rem",
};

export function ThemeProvider({
  children,
  defaultPreferences = {},
  storageKey = "dayzero-ui-preferences",
  ...props
}: ThemeProviderProps) {
  const [preferences, setPreferencesState] = useState<UIPreferences>(() => {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        return { ...defaultUIPreferences, ...defaultPreferences, ...parsed };
      } catch {
        // Fallback for old theme storage
        const oldTheme = localStorage.getItem("dayzero-ui-theme");
        if (oldTheme === "dark" || oldTheme === "light") {
          return { ...defaultUIPreferences, ...defaultPreferences, theme: oldTheme };
        }
      }
    }
    return { ...defaultUIPreferences, ...defaultPreferences };
  });

  useEffect(() => {
    const root = window.document.documentElement;

    // Remove all theme classes
    root.classList.remove("light", "dark", "ocean", "forest", "sunset", "midnight");
    
    // Remove all font family classes
    root.classList.remove("font-sans", "font-serif", "font-mono");
    
    // Remove all density classes
    root.classList.remove("density-compact", "density-default", "density-comfortable");
    
    // Remove all border radius classes
    root.classList.remove("radius-none", "radius-small", "radius-medium", "radius-large");

    // Apply theme class
    root.classList.add(preferences.theme);
    
    // Apply font family class
    root.classList.add(`font-${preferences.fontFamily}`);
    
    // Apply density class
    root.classList.add(`density-${preferences.density}`);
    
    // Apply border radius class
    root.classList.add(`radius-${preferences.borderRadius}`);

    // Apply density CSS variables
    const densitySettings = densityMap[preferences.density];
    root.style.setProperty('--spacing', densitySettings.spacing);
    root.style.setProperty('--font-size-base', densitySettings.fontSize);

    // Apply border radius CSS variable
    root.style.setProperty('--radius', borderRadiusMap[preferences.borderRadius]);

    // Apply accent color if set
    if (preferences.accentColor) {
      root.style.setProperty('--accent-custom', preferences.accentColor);
    }

    // Apply animations preference
    if (!preferences.animations) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
  }, [preferences]);

  const setPreferences = (newPreferences: Partial<UIPreferences>) => {
    const updatedPreferences = { ...preferences, ...newPreferences };
    setPreferencesState(updatedPreferences);
    localStorage.setItem(storageKey, JSON.stringify(updatedPreferences));
  };

  const setTheme = (theme: Theme) => {
    setPreferences({ theme });
  };

  const value = {
    preferences,
    setPreferences,
    setTheme,
    theme: preferences.theme,
  };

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

export const useUIPreferences = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined)
    throw new Error("useUIPreferences must be used within a ThemeProvider");

  return {
    preferences: context.preferences,
    setPreferences: context.setPreferences,
  };
};