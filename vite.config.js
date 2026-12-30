import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import blog from './vite-blog.js';

export default defineConfig({
  plugins: [
    react(),
    blog(),
    {
      name: 'rename-html',
      enforce: 'post',
      generateBundle(options, bundle) {
        if (bundle['react.html']) {
          bundle['index.html'] = {
            ...bundle['react.html'],
            fileName: 'index.html'
          };
          delete bundle['react.html'];
        }
      }
    }
  ],
  build: {
    rollupOptions: {
      input: {
        app: resolve(__dirname, 'react.html'),
        blog: resolve(__dirname, 'src/blog/main.js')
      }
    }
  }
});
