import { comparison, json, read, summarize } from './report'
const [file, baseline, detail] = process.argv.slice(2)
if (!file) throw Error('Expected capture.jsonl [baseline.jsonl] [--detail]')
const run = read(file)
const report = summarize(run)
console.log(
  json({
    ...report.summary,
    ...(baseline && baseline !== '--detail' ? { vsBaseline: comparison(read(baseline), run) } : {}),
    ...([baseline, detail].includes('--detail')
      ? { plans: report.plans, branches: report.branches }
      : {}),
  })
)
