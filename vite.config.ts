import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev and preview deliberately share ONE address (http://127.0.0.1:4173).
// Browser storage is per address, so using a single one keeps local progress in one place.
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
