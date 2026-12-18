import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.winpronex.app',
  appName: 'Winpronex',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
