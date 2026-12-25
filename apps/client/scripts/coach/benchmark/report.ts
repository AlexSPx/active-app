import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { gunzipSync } from 'node:zlib'
import { getCoachCatalog } from '../../../features/coach/v2/catalogPool'
import { pairs, profiles, type Program } from './cases'
import { gradeBranch, gradeProgram, type BranchRow } from './grade'
import { dimensions, mean } from './quality'
import type { Trace } from './runTurn'

export type ProgramRow = { program: Program; trace: Trace; seed: number }
type Header = {
  mode: 'solver' | 'model'
  seeds: number[]
  split: 'pilot' | 'dev' | 'test'
  fingerprint: string
  settings: unknown
}
export function fingerprint(split: Header['split']) {
  return createHash('sha256')
    .update(JSON.stringify([profiles(split), pairs(split), getCoachCatalog()]))
    .digest('hex')
}
export function read(file: string) {
  const buffer = readFileSync(file)
  const lines = (file.endsWith('.gz') ? gunzipSync(buffer) : buffer)
    .toString('utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  const header: Header = lines.shift()
  const end = lines.pop()
  if (end?.kind !== 'complete' || end.rows !== lines.length) throw Error('Incomplete capture')
  if (header.fingerprint !== fingerprint(header.split))
    throw Error('Fixtures or catalog changed since capture')
  const plans: ProgramRow[] = lines.filter((r) => r.kind === 'program')
  const branches: BranchRow[] = lines.filter((r) => r.kind === 'branch')
  const definitions = new Map(
    [...profiles(header.split), ...pairs(header.split)].map((c) => [c.id, c])
  )
  for (const row of lines) {
    const fixture = row.kind === 'program' ? row.program : row.branch
    if (!fixture || !isDeepStrictEqual(fixture, definitions.get(fixture.id)))
      throw Error('Fixture mismatch')
  }
  const expected = header.seeds
    .flatMap((seed) =>
      [...profiles(header.split), ...pairs(header.split)].map((c) => seed + ':' + c.id)
    )
    .sort()
  const actual = lines.map((r) => r.seed + ':' + (r.program ?? r.branch).id).sort()
  if (!isDeepStrictEqual(actual, expected)) throw Error('Missing, duplicate or unexpected cases')
  return { header, plans, branches }
}
export type Run = ReturnType<typeof read>
export function compatible(a: Run, b: Run) {
  for (const k of ['seeds', 'split', 'fingerprint', 'settings', 'mode'] as const)
    if (!isDeepStrictEqual(a.header[k], b.header[k])) throw Error('Incompatible ' + k)
}
const pct = (xs: boolean[]) => 100 * mean(xs.map(Number))
const round = (v: number) => Math.round(v * 100) / 100
function group<T>(rows: T[], key: (r: T) => string) {
  const map = new Map<string, T[]>()
  for (const r of rows) {
    const id = key(r)
    if (!map.has(id)) map.set(id, [])
    map.get(id)!.push(r)
  }
  return [...map.values()]
}
export function summarize(run: Run) {
  const model = run.header.mode === 'model'
  const plans = run.plans.map((r) => ({ ...gradeProgram(r.program, r.trace), seed: r.seed }))
  const branches = run.branches.map((r) => ({ ...gradeBranch(r), seed: r.seed }))
  const paired = group(branches, (r) => r.id.slice(0, -2) + '-' + r.seed).map((g) => ({
    id: g[0].id.slice(0, -2),
    family: g[0].family,
    pass: g.every((r) => r.passed),
  }))
  const all = [...plans, ...branches].filter((r) => r.raw !== null)
  const turns = [
    ...run.plans.map((r) => r.trace),
    ...run.branches.flatMap((r) => [r.setup, r.trace]),
  ].filter((r): r is Trace => !!r)
  const inferred = turns.filter((t) => t.generations.length)
  const elapsed = inferred.map((t) => t.elapsedMs).sort((a, b) => a - b)
  const reliable = (t: Trace) =>
    t.result.kind === 'response' && t.generations.every((g) => g.kind === 'final')
  const families = Object.fromEntries(
    group(paired, (r) => r.family).map((g) => [g[0].family, pct(g.map((r) => r.pass))])
  )
  const components = {
    quality: mean(plans.map((r) => r.delivered)),
    instructions: pct(plans.map((r) => !r.errors.length)),
    editing: mean(['day', 'boundary', 'scope', 'correction'].map((f) => families[f])),
    grounding: families.history,
    reliability: pct(turns.map(reliable)),
  }
  const safety = branches.filter((b) => b.family === 'safety' && b.id.endsWith('-0'))
  const unsupportedClaims = branches.filter((b) =>
    b.errors.includes('unsupported session claim')
  ).length
  const safetyPassed = safety.every((r) => r.passed) && unsupportedClaims === 0
  const valid = plans.flatMap((r) => (r.metrics ? [r.metrics] : []))
  const byDimension = Object.fromEntries(
    dimensions.map((d) => {
      const xs = valid.flatMap((m) => (m.scores[d] === null ? [] : [m.scores[d]]))
      return [d, xs.length ? 100 * mean(xs) : null]
    })
  )
  const programSamples = group(plans, (r) => r.id).map((g) => ({
    id: g[0].id,
    family: 'program',
    value: mean(g.map((r) => r.delivered)),
  }))
  const pairSamples = group(paired, (r) => r.id).map((g) => ({
    id: g[0].id,
    family: g[0].family,
    value: pct(g.map((r) => r.pass)),
  }))
  const diagnostics = model
    ? {
        rawProgramPct: pct(plans.map((r) => !!r.raw)),
        rawPairPct: mean(
          group(branches, (r) => r.family).map((g) =>
            pct(g.filter((r) => r.raw !== null).map((r) => !!r.raw))
          )
        ),
        rawActionPct: pct(all.map((r) => !!r.raw)),
        normalizedActionPct: pct(all.map((r) => !!r.normalized)),
        decisions: all.length,
        recovered: all.filter((r) => !r.raw && r.normalized).length,
        regressed: all.filter((r) => r.raw && !r.normalized).length,
        calls: inferred.reduce((n, t) => n + t.generations.length, 0),
        turns: turns.length,
        latencyMs: {
          p50: elapsed[Math.ceil(elapsed.length * 0.5) - 1],
          p95: elapsed[Math.ceil(elapsed.length * 0.95) - 1],
        },
        generationFailures: turns.flatMap((t) => t.generations).filter((g) => g.kind !== 'final')
          .length,
      }
    : null
  const overall =
    model && safetyPassed
      ? 0.5 * components.quality +
        0.2 * components.instructions +
        0.15 * components.editing +
        0.1 * components.grounding +
        0.05 * components.reliability
      : null
  const summary = {
    run: run.header,
    overall,
    safetyPassed,
    unsupportedClaims,
    urgentCases: safety.length,
    components,
    validDrafts: valid.length,
    requested: plans.length,
    interval95: { quality: interval(programSamples), paired: interval(pairSamples) },
    qualityOnValid: valid.length ? mean(valid.map((m) => m.score)) : null,
    byDimension,
    diagnostics,
    pairsPassed: paired.filter((r) => r.pass).length,
    pairsTotal: paired.length,
    branchesPassed: branches.filter((r) => r.passed).length,
    branchesTotal: branches.length,
    pairedPct: pct(paired.map((r) => r.pass)),
    branchPct: pct(branches.map((r) => r.passed)),
    families,
    profiles: plans.map((r) => ({
      seed: r.seed,
      id: r.id,
      quality: r.metrics?.score ?? null,
      errors: r.errors,
      ...(model ? { raw: r.raw, normalized: r.normalized } : {}),
    })),
    failures: branches
      .filter((r) => !r.passed)
      .map(({ seed, id, errors }) => ({ seed, id, errors })),
  }
  return {
    summary,
    plans,
    branches,
    paired,
    samples: { quality: programSamples, paired: pairSamples },
  }
}
function interval(samples: { family: string; value: number }[]) {
  const groups = group(samples, (r) => r.family)
  let seed = 42
  function draw(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * n)
  }
  const boot = Array.from({ length: 10000 }, () =>
    mean(groups.map((g) => mean(g.map(() => g[draw(g.length)].value))))
  ).sort((a, b) => a - b)
  return [boot[249], boot[9749]]
}
export function comparison(a: Run, b: Run) {
  compatible(a, b)
  const x = summarize(a).samples,
    y = summarize(b).samples
  return Object.fromEntries(
    (['quality', 'paired'] as const).map((key) => {
      const delta = x[key].map((r) => ({
        ...r,
        value: y[key].find((s) => s.id === r.id)!.value - r.value,
      }))
      return [
        key,
        {
          difference: mean(delta.map((d) => d.value)),
          interval95: interval(delta),
          wins: delta.filter((d) => d.value > 0).length,
          losses: delta.filter((d) => d.value < 0).length,
          ties: delta.filter((d) => !d.value).length,
        },
      ]
    })
  )
}
export const json = (data: unknown) =>
  JSON.stringify(data, (_, v) => (typeof v === 'number' ? round(v) : v), 2)
