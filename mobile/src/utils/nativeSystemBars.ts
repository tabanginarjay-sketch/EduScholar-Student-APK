import { registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { isNativeAndroid } from './serverConfig';

export const LIGHT_SYSTEM_BG = '#EEF4FD';
export const DARK_SYSTEM_BG = '#060D1C';
export const CANOPY_NAVY_BG = '#061126';

interface EduScholarSystemBarsPlugin {
  setThemeAppearance(options: {
    isDark: boolean;
    backgroundColor: string;
    lightStatusBar: boolean;
    lightNavigationBar: boolean;
  }): Promise<void>;
}

const EduScholarSystemBars = registerPlugin<EduScholarSystemBarsPlugin>('EduScholarSystemBars');

/**
 * Synchronizes both web/PWA `<meta name="theme-color">` and native Android/iOS
 * SystemBars + edge-to-edge window/WebView chrome with the active resolved theme.
 * Gracefully degrades to browser `<meta name="theme-color">` when running outside native Capacitor.
 */
export async function syncSystemBarsAppearance(resolvedTheme: 'light' | 'dark'): Promise<void> {
  const isDark = resolvedTheme === 'dark';
  const bgColor = isDark ? DARK_SYSTEM_BG : LIGHT_SYSTEM_BG;

  // 1. Browser / PWA top chrome & CSS color-scheme synchronization
  if (typeof document !== 'undefined') {
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    let meta = document.querySelector('meta[name="theme-color"]:not([media])') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    }
    if (meta) {
      meta.setAttribute('content', CANOPY_NAVY_BG);
    } else {
      const created = document.createElement('meta');
      created.name = 'theme-color';
      created.content = CANOPY_NAVY_BG;
      document.head.appendChild(created);
    }
  }

  // 2. Native Capacitor 8 SystemBars + Android edge-to-edge Window/DecorView chrome
  if (!isNativeAndroid()) return;

  try {
    // Keep top status bar icons crisp white over the Royal Navy Aurora canopy across all screens
    await SystemBars.setStyle({
      style: SystemBarsStyle.Dark,
    });
  } catch {
    // Ignore on platforms where SystemBars.setStyle is unsupported
  }

  try {
    await EduScholarSystemBars.setThemeAppearance({
      isDark,
      backgroundColor: bgColor,
      lightStatusBar: false,
      lightNavigationBar: !isDark,
    });
  } catch {
    // Ignore when native bridge plugin is unavailable (e.g. unit test mocks)
  }
}
