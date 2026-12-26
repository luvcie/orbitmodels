import { defineConfig } from 'vite';

// Relative base so the built site works from any static host or subpath.
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three',
              test: /[\\/]node_modules[\\/]three[\\/]/,
            },
          ],
        },
      },
    },
  },
});
