// Type check the project. @anon-aadhaar/core ships TypeScript source that does not
// pass under this project's settings, so errors inside that package are ignored.
// Nothing else is.
import { spawnSync } from 'node:child_process'

const { stdout, error } = spawnSync('npx', ['tsc', '--noEmit', '--pretty', 'false'], { encoding: 'utf8' })
if (error) throw error

const errors = stdout.split('\n').filter((line) => /error TS\d+/.test(line))
const ours = errors.filter((line) => !line.startsWith('node_modules/@anon-aadhaar/'))
if (ours.length > 0) {
  console.error(ours.join('\n'))
  process.exit(1)
}
console.log(`No type errors (${errors.length} ignored inside @anon-aadhaar).`)
