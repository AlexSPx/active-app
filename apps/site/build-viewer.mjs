import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(siteDir, '../..');
const modelDir = path.join(repoDir, 'tools/exercise-model');
const outputDir = path.resolve(process.argv[2] ?? path.join(repoDir, '_site'));

const { default: esbuild } = await import(
  path.join(modelDir, 'node_modules/esbuild/lib/main.js')
);
const { GLTFLoader } = await import(
  path.join(modelDir, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js')
);
const { MeshoptDecoder } = await import(
  path.join(modelDir, 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js')
);
const { createExerciseGroups } = await import(path.join(modelDir, 'clips.mjs'));

const bytes = Uint8Array.from(await readFile(path.join(modelDir, 'anatomy.glb')));
const asset = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer, '');
const groups = createExerciseGroups(asset);
const exerciseIndex = groups.map(([label, entries]) => [
  label,
  Object.entries(entries).map(([id, { name }]) => [id, name]),
]);

const catalog = JSON.parse(
  await readFile(path.join(repoDir, 'apps/client/lib/data/exercise-catalog.json'), 'utf8'),
);
assert.deepEqual(
  exerciseIndex.flatMap(([, items]) => items.map(([id]) => id)).sort(),
  catalog.map(({ id }) => id).sort(),
);

const licenses = await readFile(path.join(modelDir, 'VIEWER-LICENSES.txt'), 'utf8');
const viewerEntry = path.join(modelDir, 'viewer.mjs');
const lazyClips = path.join(siteDir, 'lazy-clips.mjs');

await esbuild.build({
  entryPoints: [viewerEntry],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'inline',
  banner: { js: `/*${licenses}\n*/` },
  outfile: path.join(outputDir, 'assets/exercise-viewer.mjs'),
  nodePaths: [path.join(modelDir, 'node_modules')],
  plugins: [
    {
      name: 'web-lazy-clips',
      setup(build) {
        build.onResolve({ filter: /^\.\/clips\.mjs$/ }, (args) => {
          if (path.resolve(args.importer) === viewerEntry) {
            return { path: lazyClips };
          }
          return null;
        });
        build.onResolve({ filter: /^virtual:exercise-index$/ }, () => ({
          path: 'exercise-index',
          namespace: 'virtual-exercise-index',
        }));
        build.onLoad({ filter: /.*/, namespace: 'virtual-exercise-index' }, () => ({
          contents: `export default ${JSON.stringify(exerciseIndex)};`,
          loader: 'js',
        }));
      },
    },
  ],
});
