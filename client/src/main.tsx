import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { pwaManager } from "./lib/pwa";
import { pwaSessionManager } from "./lib/pwa-session-manager";

// Initialize PWA functionality
pwaManager.init().then(() => {
  console.log('✅ PWA Manager initialized');
  
  // Request persistent storage for better offline experience
  pwaManager.requestPersistentStorage();

  // Initialize PWA session management for Safari iOS background/foreground handling
  pwaSessionManager.init({
    sessionStaleThreshold: 10000, // 10 seconds for iOS PWA responsiveness
    enableDebugLogging: true,
  });
  console.log('✅ PWA Session Manager initialized');
}).catch(error => {
  console.error('❌ PWA initialization failed:', error);
});

// Store install prompt for later use
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as any).__pwaInstallPrompt = e;
  console.log('📱 PWA install prompt captured');
});

// Listen for app installation
window.addEventListener('appinstalled', () => {
  console.log('✅ PWA has been installed');
  localStorage.setItem('pwa-installed', 'true');
});

createRoot(document.getElementById("root")!).render(<App />);
