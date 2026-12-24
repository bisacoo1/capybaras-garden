export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export const INSTALL_PROMPT_CHANGE_EVENT = 'capybara-installpromptchange';

let deferredInstallPrompt: InstallPromptEvent | null = null;
let initialized = false;

export function initializeWebInstallPrompt() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as InstallPromptEvent;
    window.dispatchEvent(new Event(INSTALL_PROMPT_CHANGE_EVENT));
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    window.dispatchEvent(new Event(INSTALL_PROMPT_CHANGE_EVENT));
  });
}

export function getDeferredInstallPrompt() {
  return deferredInstallPrompt;
}

export function clearDeferredInstallPrompt() {
  deferredInstallPrompt = null;
  window.dispatchEvent(new Event(INSTALL_PROMPT_CHANGE_EVENT));
}
