import { spawnSync } from 'node:child_process'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [device, outputDir] = process.argv.slice(2)
if (!device || !outputDir || !path.isAbsolute(outputDir)) {
  throw new Error('Usage: capture-ios-screenshots.mjs <simulator UDID> <absolute output directory>')
}

const source = fileURLToPath(new URL('../maestro/ios-screenshots/', import.meta.url))
const workspace = path.join(outputDir, 'flows')
const diagnostics = path.join(outputDir, 'diagnostics')
const screenshots = path.join(outputDir, 'screenshots')
await mkdir(diagnostics, { recursive: true })
await mkdir(screenshots, { recursive: true })
await cp(source, workspace, { recursive: true })

const expected = new Set()
for (const file of await readdir(source)) {
  if (!file.endsWith('.yaml')) continue
  const flow = await readFile(path.join(source, file), 'utf8')
  for (const [, name] of flow.matchAll(/^\s*- takeScreenshot: ([\w-]+)$/gm)) {
    expected.add(`${name}.png`)
  }
}

const routes = JSON.parse(await readFile(path.join(source, 'routes.json'), 'utf8'))
for (const [name, route, visible] of routes) {
  const commands = [
    { openLink: `activenext:///${route}` },
    {
      runFlow: {
        when: { visible: 'Open in.*Active Next.*' },
        commands: [{ tapOn: 'Open' }],
      },
    },
    { extendedWaitUntil: { visible, timeout: 15000 } },
    { waitForAnimationToEnd: { timeout: 2000 } },
    { takeScreenshot: name },
  ]
  const flow = `appId: com.alexspx.activenext\n---\n${JSON.stringify(commands, null, 2)}\n`
  await writeFile(path.join(workspace, `route-${name}.yaml`), flow)
  expected.add(`${name}.png`)
}

const run = spawnSync(
  'maestro',
  [
    'test',
    '--udid', device,
    '--format', 'JUNIT',
    '--output', path.join(diagnostics, 'results.xml'),
    '--test-output-dir', diagnostics,
    workspace,
  ],
  { stdio: 'inherit' }
)

const files = await readdir(diagnostics, { recursive: true })
const captured = new Set()
for (const file of files) {
  const name = path.basename(file)
  if (!expected.has(name)) continue
  await cp(path.join(diagnostics, file), path.join(screenshots, name))
  captured.add(name)
}

const missing = [...expected].filter((name) => !captured.has(name)).sort()
const summary = [
  `# iPhone simulator screenshots`,
  '',
  `Captured ${captured.size} of ${expected.size} planned screenshots.`,
  '',
  ...(missing.length ? ['## Missing screenshots', '', ...missing.map((name) => `- ${name}`), ''] : []),
  '## Captured screenshots',
  '',
  ...[...captured].sort().map((name) => `- ${name}`),
  '',
].join('\n')
await writeFile(path.join(screenshots, 'coverage.md'), summary)

if (run.error) throw run.error
if (run.status !== 0 || missing.length) process.exitCode = 1
