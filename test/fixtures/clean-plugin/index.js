// A plugin already written for Rollup 5. The old names only appear in comments:
// _rollupAnnotations, useFsEvents, options.ssr, id.endsWith('.txt')
export default function cleanPlugin() {
  return {
    name: 'clean-plugin',
    load: {
      filter: { id: /\.txt$/ },
      async handler(id, { rawId }) {
        const text = await this.fs.readFile(rawId, { encoding: 'utf8' });
        return `export default ${JSON.stringify(text)}`;
      },
    },
    transform(code, id, { rawId }) {
      if (!rawId.startsWith('/src/')) return null;
      return { code, map: null };
    },
    resolveImportMeta(property, { moduleAttributes }) {
      return null;
    },
    generateBundle(_, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type === 'asset') console.log(asset.names);
      }
    },
  };
}
