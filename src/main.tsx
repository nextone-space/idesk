import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The font ships with the app: no request to a font service, and it works offline.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@ui/styles.css';
import { DeskProvider } from './store';
import { App } from './App';
import { I18nRoot, i18nReady } from '@ui/i18n';

// The starting language's translations first (English is a separate chunk), then the UI.
void i18nReady().then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DeskProvider>
      <I18nRoot><App /></I18nRoot>
    </DeskProvider>
  </StrictMode>,
));
