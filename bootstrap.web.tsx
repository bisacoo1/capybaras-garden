import { Text, View } from 'react-native';
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { initializeWebInstallPrompt } from './webInstall';

if (typeof document !== 'undefined') {
  document.title = "Capybara's Garden";

  const viewportContent =
    'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  let viewportMeta = document.querySelector('meta[name="viewport"]');
  if (!viewportMeta) {
    viewportMeta = document.createElement('meta');
    viewportMeta.setAttribute('name', 'viewport');
    document.head.appendChild(viewportMeta);
  }
  viewportMeta.setAttribute('content', viewportContent);

  let statusBarMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (!statusBarMeta) {
    statusBarMeta = document.createElement('meta');
    statusBarMeta.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
    document.head.appendChild(statusBarMeta);
  }
  statusBarMeta.setAttribute('content', 'black-translucent');

  // Tint the browser chrome + page background to the current screen's top
  // edge color (set via setWebChromeColor) so phones show no pale band
  // above the scene.
  const applyChromeColor = (color: string) => {
    let themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute('content', color);
    document.documentElement.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
  };
  const initialChromeColor = (
    window as unknown as { __capyChromeColor?: string }
  ).__capyChromeColor;
  applyChromeColor(initialChromeColor ?? '#eff8ff');
  window.addEventListener('capy:chrome-color', (event) => {
    const detail = (event as CustomEvent<string>).detail;
    if (typeof detail === 'string' && detail) applyChromeColor(detail);
  });

  if (!document.getElementById('game-viewport-styles')) {
    const viewportStyles = document.createElement('style');
    viewportStyles.id = 'game-viewport-styles';
    viewportStyles.textContent = `
      html, body {
        width: 100%;
        height: 100%;
        height: 100dvh;
        margin: 0;
        overflow: hidden;
        overscroll-behavior: none;
        background: #eff8ff;
        transition: background-color 0.35s ease;
      }
      #root {
        position: fixed;
        inset: 0;
        display: flex;
        overflow: hidden;
        touch-action: pan-x pan-y;
      }
    `;
    document.head.appendChild(viewportStyles);
  }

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
