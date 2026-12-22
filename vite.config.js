import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder (e.g. GitHub Pages).
  base: './',
  // WebXR needs a secure origin: localhost counts, a LAN address needs HTTPS.
  plugins: mode === 'wifi' ? [basicSsl()] : [],
  build: { chunkSizeWarningLimit: 900 },
}));
