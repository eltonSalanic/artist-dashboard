import { resolve } from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compiles the specs instead of esbuild because Nest's dependency
// injection reads the constructor types that `emitDecoratorMetadata` writes,
// and esbuild doesn't emit decorator metadata.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: [
      {
        find: /^@artist\/shared$/,
        replacement: resolve(
          import.meta.dirname,
          '../../packages/shared/src/index.ts',
        ),
      },
      {
        find: /^@artist\/shared\/(.*)$/,
        replacement:
          resolve(import.meta.dirname, '../../packages/shared/src') + '/$1',
      },
    ],
  },
  test: {
    globals: true,
    root: 'src',
    include: ['**/*.spec.ts'],
    environment: 'node',
    coverage: {
      include: ['**/*.ts'],
      reportsDirectory: '../coverage',
    },
  },
});
