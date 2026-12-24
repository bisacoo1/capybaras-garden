import { Text, View } from 'react-native';
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { initializeWebInstallPrompt } from './webInstall';

if (typeof document !== 'undefined') {
  document.title = "Capybara's Garden";

  const manifestLink = document.createElement('link');
  manifestLink.rel = 'manifest';
  manifestLink.href = '/manifest.json';
  document.head.appendChild(manifestLink);

  const appleIconLink = document.createElement('link');
  appleIconLink.rel = 'apple-touch-icon';
  appleIconLink.href = '/capybara-icon-192.png';
  document.head.appendChild(appleIconLink);

  const appleWebAppMeta = document.createElement('meta');
  appleWebAppMeta.name = 'apple-mobile-web-app-capable';
  appleWebAppMeta.content = 'yes';
  document.head.appendChild(appleWebAppMeta);
}

initializeWebInstallPrompt();

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/service-worker.js').catch((error: unknown) => {
    console.error('Unable to register the app service worker.', error);
  });
}

export default function WebBootstrap() {
  return (
    <WithSkiaWeb
      getComponent={() => import('./App')}
      opts={{
        locateFile: (file) => (file.endsWith('.wasm') ? '/canvaskit.wasm' : file),
      }}
      fallback={
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff0d6' }}>
          <Text style={{ color: '#573722', fontSize: 20, fontWeight: '800' }}>Opening your garden...</Text>
        </View>
      }
    />
  );
}
