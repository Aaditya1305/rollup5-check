import { readFileSync } from 'node:fs';
import { createFilter, attachScopes } from '@rollup/pluginutils';

export default function oldPlugin() {
  return {
    name: 'old-plugin',
    resolveId(source, importer, options) {
      return this.resolve(source, importer, { importerAttributes: { type: 'json' }, skipSelf: true });
    },
    load(id) {
      if (!id.endsWith('.txt')) return null;
      return { code: `export default ${JSON.stringify(readFileSync(id, 'utf8'))}`, attributes: { type: 'text' } };
    },
    transform(code, id, options) {
      if (options?.ssr) return null;
      const info = this.getModuleInfo(id);
      const copy = { ...info.ast };
      this.getModuleInfo(id).ast.body.push(null);
      const ast = this.parse(code);
      const scope = attachScopes(ast, 'scope');
      if (ast.body[0]._rollupAnnotations) return null;
      return { code, map: this.getCombinedSourcemap(), ast };
    },
    resolveImportMeta(property, { attributes, chunkId }) {
      return null;
    },
    generateBundle(_, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type === 'asset') console.log(asset.name);
      }
    },
  };
}
