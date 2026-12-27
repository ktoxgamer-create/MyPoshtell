import '@fontsource-variable/vollkorn/wght.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/poppins/800.css';
import './styles.css';
import './web.css';
import './android.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { App } from './App.tsx';
import { BackStack, startBackStack } from './backStack.tsx';
import { ui } from './platform.ts';
import { ToastProvider } from './toast.tsx';

document.documentElement.dataset.ui = ui;
if (ui === 'android') document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#FFFFFF');

startBackStack();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <BackStack>
        <ToastProvider>
          <App />
        </ToastProvider>
      </BackStack>
    </HashRouter>
  </StrictMode>,
);
