import type { ConfigContext, ExpoConfig } from 'expo/config';

const baseConfig = require('./app.json').expo as ExpoConfig;

export default ({ config }: ConfigContext): ExpoConfig => {
  const channel = process.env.EXPO_PUBLIC_APP_CHANNEL ?? 'production';
  const isPreview = channel === 'preview';

  return {
    ...config,
    ...baseConfig,
    name: isPreview ? 'Chess Knight Club (PREVIEW)' : baseConfig.name,
    scheme: isPreview ? 'ckc-preview' : baseConfig.scheme,
    android: {
      ...baseConfig.android,
      package: isPreview
        ? 'in.chessknightclub.app.preview'
        : (baseConfig.android?.package ?? 'in.chessknightclub.app'),
    },
    extra: {
      ...baseConfig.extra,
      apiBaseUrl:
        process.env.EXPO_PUBLIC_API_BASE_URL ??
        (baseConfig.extra?.apiBaseUrl as string | undefined) ??
        'https://api.chessknightclub.in',
      appChannel: channel,
    },
  };
};
