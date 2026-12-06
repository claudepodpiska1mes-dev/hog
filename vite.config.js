import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' — обязательно для GitHub Pages (проект раздаётся не из корня домена).
export default defineConfig({
  base: './',
  plugins: [react()],
});
