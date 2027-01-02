import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { seo } from './seo';
import { disclaimerDate } from './disclaimerDate';

export default defineConfig({
  define: { __DISCLAIMER_DATE__: JSON.stringify(disclaimerDate()) },
  plugins: [react(), seo(process.env)],
});
