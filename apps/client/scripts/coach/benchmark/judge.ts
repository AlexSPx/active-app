import { readFileSync, writeFileSync } from 'node:fs'
import { json, read } from './report'
import { prepareJudge, tallyJudge } from './judgePacket'

const [command, first, second, third, ...extra] = process.argv.slice(2)
if (!extra.length && command === 'prepare' && first && second) {
  const prefix = third ?? second
  const packet = prepareJudge(read(first), third ? read(second) : undefined)
  writeFileSync(prefix + '.key.json', json(packet.key), { flag: 'wx', mode: 0o600 })
  writeFileSync(prefix + '.prompt.md', packet.prompt, { flag: 'wx' })
  console.log('Give the judge only ' + prefix + '.prompt.md')
} else if (!extra.length && command === 'tally' && first && second && third) {
  console.log(
    json(
      tallyJudge(
        JSON.parse(readFileSync(first, 'utf8')),
        JSON.parse(readFileSync(second, 'utf8')),
        third
      )
    )
  )
} else
  throw Error(
    'Expected prepare capture [candidate] prefix OR tally key.json answers.json "harness/model"'
  )
