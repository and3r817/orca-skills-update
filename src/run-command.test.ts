import { assert, test } from 'orca/testing'
import { runCommand } from './run-command'

test('returns the exit code with standard output and standard error', async () => {
  assert.deepEqual(await runCommand('/bin/sh', ['-c', 'echo out; echo err >&2; exit 3']), { code: 3, output: 'out\nerr\n' })
})

test('reports exit code 127 when the command does not exist', async () => {
  assert.equal((await runCommand('/nonexistent/orca-skills-update-binary', [])).code, 127)
})
