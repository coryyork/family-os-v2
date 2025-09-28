import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
// import { pwaManager } from "./lib/pwa";

// CRITICAL: PWA/Service Worker completely disabled to fix Safari Mobile voice AI issues
// The service worker was causing WebSocket connection problems on Safari Mobile
// where voice AI would only work once after clearing cache, then fail on subsequent attempts.
// Disabled until proper service worker handling can be implemented for production.
console.log('⚠️ PWA/Service Worker disabled to ensure Safari Mobile compatibility');

// Initialize PWA functionality - DISABLED
// pwaManager.init().then(() => {
//   console.log('✅ PWA Manager initialized');
//   
//   // Request persistent storage for better offline experience
//   pwaManager.requestPersistentStorage();
// }).catch(error => {
//   console.error('❌ PWA initialization failed:', error);
// });

// Store install prompt for later use - DISABLED
// window.addEventListener('beforeinstallprompt', (e) => {
//   e.preventDefault();
//   (window as any).__pwaInstallPrompt = e;
//   console.log('📱 PWA install prompt captured');
// });

// Listen for app installation - DISABLED
// window.addEventListener('appinstalled', () => {
//   console.log('✅ PWA has been installed');
//   localStorage.setItem('pwa-installed', 'true');
// });

createRoot(document.getElementById("root")!).render(<App />);
