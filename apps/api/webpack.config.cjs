// CommonJS (.cjs) because Nest's CLI loads this file with require(), and the
// package is "type": "module".
//
// Prisma 7 generates TS files that import with `.js` extensions, and the API's
// own relative imports carry `.js` too (nodenext ESM); teach webpack to
// resolve those back to the `.ts` sources.
//
// The bundle is an ES module (dist/main.js plus import()-loaded chunks), the
// same format as the source. Packages left external (the few npm installs
// under apps/api/node_modules rather than the hoisted root) are loaded with
// createRequire, which handles both CommonJS and ES-module packages on Node 24.
//
// @resvg/resvg-js loads a native binary for the machine it runs on, which
// webpack can't bundle, so it is always external.
//
// `devtool` writes dist/main.js.map next to the bundle (Nest's default is
// none). `start:prod` runs Node with --enable-source-maps, so stack traces in
// logs and Sentry point at src/*.ts lines instead of one huge main.js.
//
// The map names each source by its absolute path (not webpack://api/./src/…),
// so those stack frames are real files on disk. The source ships in the same
// container, so Sentry's context lines read the code around each frame from
// there: readable traces with no source map upload or auth token.
const nodeExternals = require('webpack-node-externals');

module.exports = (options) => ({
  ...options,
  devtool: 'source-map',
  experiments: { ...options.experiments, outputModule: true },
  externals: [
    nodeExternals({ importType: 'node-commonjs' }),
    { '@resvg/resvg-js': 'node-commonjs @resvg/resvg-js' },
  ],
  // Bundled CommonJS code that reads __dirname/__filename gets the bundle's
  // own location, from import.meta.url (Nest's default leaves them as free
  // variables, which don't exist in an ES module).
  node: { __dirname: 'node-module', __filename: 'node-module' },
  output: {
    ...options.output,
    module: true,
    chunkFormat: 'module',
    chunkLoading: 'import',
    library: { type: 'module' },
    devtoolModuleFilenameTemplate: '[absolute-resource-path]',
  },
  resolve: {
    ...options.resolve,
    extensionAlias: {
      '.js': ['.ts', '.js'],
    },
  },
});
