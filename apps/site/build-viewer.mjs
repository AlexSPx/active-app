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

function replaceExact(source, target, replacement) {
  assert.ok(source.includes(target), `Expected viewer.mjs snippet not found:\n${target}`);
  return source.replace(target, replacement);
}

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
      name: 'web-lazy-viewer',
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
        build.onLoad({ filter: /viewer\.mjs$/ }, async (args) => {
          if (path.resolve(args.path) !== viewerEntry) return null;
          let source = await readFile(args.path, 'utf8');
          source = replaceExact(
            source,
            "const initialExercise = params.get('exercise') ?? 'local:exercise:Bodyweight_Squat';",
            "const initialExercise = params.get('exercise') ?? stage.dataset.exercise ?? 'local:exercise:Bodyweight_Squat';",
          );
          source = replaceExact(
            source,
            "  document.title = exercise.name + ' · Exercise anatomy';\n  byId('exercise-name').textContent = exercise.name;",
            "  if (!stage.dataset.exercise) document.title = exercise.name + ' · Exercise anatomy';\n  const headingEl = byId('exercise-name'); if (headingEl) headingEl.textContent = exercise.name;",
          );
          source = replaceExact(
            source,
            "  previousExercise.disabled = exercisePicker.selectedIndex <= 0;\n  nextExercise.disabled = exercisePicker.selectedIndex >= exercisePicker.options.length - 1;\n  byId('exercise-position').textContent = `${exercisePicker.selectedIndex + 1} / ${exercisePicker.options.length}`;",
            "  if (exercisePicker && previousExercise && nextExercise) {\n    previousExercise.disabled = exercisePicker.selectedIndex <= 0;\n    nextExercise.disabled = exercisePicker.selectedIndex >= exercisePicker.options.length - 1;\n    const pos = byId('exercise-position'); if (pos) pos.textContent = `${exercisePicker.selectedIndex + 1} / ${exercisePicker.options.length}`;\n  }",
          );
          source = replaceExact(
            source,
            "for (const [button, offset] of [[previousExercise, -1], [nextExercise, 1]]) {\n  button.addEventListener('click', () => {\n    exercisePicker.selectedIndex += offset;\n    selectExercise(exercisePicker.value);\n    start();\n  });\n}",
            "if (previousExercise && nextExercise && exercisePicker) {\n  for (const [button, offset] of [[previousExercise, -1], [nextExercise, 1]]) {\n    button.addEventListener('click', () => {\n      exercisePicker.selectedIndex += offset;\n      selectExercise(exercisePicker.value);\n      start();\n    });\n  }\n}",
          );
          source = replaceExact(
            source,
            "if (mode !== 'app') {\n  for (const [label, group] of groups) {\n    const options = document.createElement('optgroup');\n    options.label = label;\n    for (const [id, { name }] of Object.entries(group).sort(([, a], [, b]) => a.name.localeCompare(b.name))) {\n      options.append(new Option(name, id));\n    }\n    exercisePicker.append(options);\n  }\n  exercisePicker.addEventListener('change', () => selectExercise(exercisePicker.value));\n}\nexercisePicker.value = initialExercise;\nif (Object.hasOwn(entries, initialExercise)) {\n  selectExercise(initialExercise);\n  exercisePicker.disabled = timeline.disabled = play.disabled = false;",
            "if (mode !== 'app' && exercisePicker) {\n  for (const [label, group] of groups) {\n    const options = document.createElement('optgroup');\n    options.label = label;\n    for (const [id, { name }] of Object.entries(group).sort(([, a], [, b]) => a.name.localeCompare(b.name))) {\n      options.append(new Option(name, id));\n    }\n    exercisePicker.append(options);\n  }\n  exercisePicker.addEventListener('change', () => selectExercise(exercisePicker.value));\n  exercisePicker.value = initialExercise;\n}\nif (Object.hasOwn(entries, initialExercise)) {\n  selectExercise(initialExercise);\n  if (exercisePicker) exercisePicker.disabled = false;\n  timeline.disabled = play.disabled = false;",
          );
          return { contents: source, loader: 'js', resolveDir: modelDir };
        });
      },
    },
  ],
});
