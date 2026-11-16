import React, { createContext, useContext, useState, useEffect } from 'react';

export type ThemeId =
  | 'emerald-fresh'
  | 'mint-sage'
  | 'forest-morning'
  | 'olive-botanical'
  | 'dark-emerald';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  isLight: boolean;
  swatches: {
    canvas: string;
    shell: string;
    accent: string;
  };
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'emerald-fresh',
    name: 'Hijau Zamrud',
    subtitle: 'Putih bersih dengan aksen zamrud segar',
    isLight: true,
    swatches: {
      canvas: '#F2F8F5',
      shell: '#E6F4EC',
      accent: '#059669'
    }
  },
  {
    id: 'mint-sage',
    name: 'Hijau Mint Cerah',
    subtitle: 'Nuansa mint & sage lembut yang sejuk',
    isLight: true,
    swatches: {
      canvas: '#EFF7F5',
      shell: '#DFF2EC',
      accent: '#0D9488'
    }
  },
  {
    id: 'forest-morning',
    name: 'Hijau Daun Pagi',
    subtitle: 'Dominasi hijau dedaunan madrasah yang tenang',
    isLight: true,
    swatches: {
      canvas: '#EBF5ED',
      shell: '#DCEEE0',
      accent: '#15803D'
    }
  },
  {
    id: 'olive-botanical',
    name: 'Hijau Zaitun Cerah',
    subtitle: 'Hijau zaitun botanikal hangat & cerah',
    isLight: true,
    swatches: {
      canvas: '#F4F7EC',
      shell: '#E9F0DA',
      accent: '#4D7C0F'
    }
  },
  {
    id: 'dark-emerald',
    name: 'Gelap Zamrud (Malam)',
    subtitle: 'Mode gelap klasik untuk ruang redup',
    isLight: false,
    swatches: {
      canvas: '#0A0A0B',
      shell: '#0F0F11',
      accent: '#10B981'
    }
  }
];

interface ThemeContextType {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  currentThemeOption: ThemeOption;
}

const STORAGE_THEME_KEY = 'CBT_MADRASAH_THEME_V2';

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY) as ThemeId | null;
      if (saved && THEME_OPTIONS.some(t => t.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage read issues
    }
    return 'emerald-fresh';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const opt = THEME_OPTIONS.find(t => t.id === theme);
    document.documentElement.style.colorScheme = opt?.isLight === false ? 'dark' : 'light';
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage write issues
    }
  }, [theme]);

  const setTheme = (nextTheme: ThemeId) => {
    setThemeState(nextTheme);
  };

  const currentThemeOption = THEME_OPTIONS.find(t => t.id === theme) || THEME_OPTIONS[0];

  return (
    <ThemeContext.Provider value={{ theme, setTheme, currentThemeOption }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
