import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'production' ? '/MSExcel_ChartPicker/' : '/',
  server: {
    host: true,
    allowedHosts: ['.preview.devinapps.com'],
  },
}));
