import json from './data.json' assert { type: 'json' };

export default {
  input: 'src/index.js',
  cache: JSON.parse(JSON.stringify(previous.cache)),
  maxParallelFileOps: 20,
  watch: {
    chokidar: { useFsEvents: false, ignored: ['**/*.log'] },
  },
  output: {
    dir: 'dist',
    sourcemap: true,
    externalImportAssertions: true,
    assetFileNames: (info) => `assets/${info.names[0]}`,
    manualChunks(id) {
      if (id.includes('node_modules')) return 'vendor';
    },
  },
};
