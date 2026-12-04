import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { getFirebaseAnalytics } from './lib/firebase';
import { PromptProvider } from './components/PromptDialog';

void getFirebaseAnalytics();

createRoot(document.getElementById('root')!).render(
  <PromptProvider>
    <App />
  </PromptProvider>
);
