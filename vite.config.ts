import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SERVER = `http://localhost:${process.env.API_PORT ?? 3001}`;

export default defineConfig({
  plugins: [react()],
  json: { stringify: true }, // el bestiario se lee con JSON.parse, más rápido que como código
  server: {
    port: 5173,
    proxy: {
      '/api': SERVER,
      '/uploads': SERVER,
      '/socket.io': { target: SERVER, ws: true },
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        // Librerías en archivos propios: cambian poco y el navegador las conserva entre versiones
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return;
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/socket\.io|engine\.io/.test(id)) return 'socket';
          if (/[\\/]three[\\/]/.test(id)) return 'three';
        },
      },
    },
  },
});
