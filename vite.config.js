import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, transformWithEsbuild } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function jsxInJsFiles() {
  return {
    name: 'jsx-in-js-files',
    enforce: 'pre',
    async transform(code, id) {
      if (!id.includes('node_modules') && id.endsWith('.js')) {
        return transformWithEsbuild(code, id, {
          loader: 'jsx',
          jsx: 'automatic',
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [jsxInJsFiles(), react()],
  resolve: {
    alias: {
      'react-native': 'react-native-web',
      'expo-status-bar': path.resolve(__dirname, 'node_modules/expo-status-bar/src/StatusBar.web.ts'),
    },
    extensions: ['.web.mjs', '.web.js', '.web.jsx', '.web.ts', '.web.tsx', '.mjs', '.js', '.jsx', '.ts', '.tsx', '.json'],
  },
  define: {
    global: 'globalThis',
    __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
    'process.env.EXPO_OS': JSON.stringify('web'),
  },
  optimizeDeps: {
    esbuildOptions: {
      loader: { '.js': 'jsx' },
      resolveExtensions: ['.web.mjs', '.web.js', '.web.jsx', '.mjs', '.js', '.jsx', '.json'],
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
