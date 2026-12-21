// Bundles src/hero.js, with the game's 3D modules and three.js, into hero.js at the site root.
// Needs the game's repository beside this one (../Chess With Ai) with its node_modules installed.
// Run: node build.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '../Chess With Ai');
const esbuild = createRequire(path.join(app, 'package.json'))('esbuild');

await esbuild.build({
  entryPoints: [path.join(here, 'src/hero.js')],
  outfile: path.join(here, 'hero.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  nodePaths: [path.join(app, 'node_modules')],
  legalComments: 'eof',
  logLevel: 'info',
});
