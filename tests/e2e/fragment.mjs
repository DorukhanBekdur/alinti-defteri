// e2e testinin, TypeScript kaynağını (src/shared/textFragment.ts) çalıştırabilmesi için esbuild ile derlenmiş kopyası.
import { build } from 'esbuild';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const out = await build({
  entryPoints: [path.join(root, 'src/shared/textFragment.ts')],
  bundle: true,
  format: 'esm',
  write: false,
});
const code = out.outputFiles[0].text;
const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
export const buildTextFragmentUrl = mod.buildTextFragmentUrl;
