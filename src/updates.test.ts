import { assert, test } from 'orca/testing'
import type { CommandResult, RunCommand } from './run-command'
import { applyUpdates, findUpdates, Updates } from './updates'

type FakeRun = RunCommand & { calls: string[] }

function fake(answers: Record<string, CommandResult>): FakeRun {
  const calls: string[] = []
  const run = async (file: string, args: readonly string[]): Promise<CommandResult> => {
    const line = [file, ...args].join(' ')
    calls.push(line)
    return answers[line] ?? { code: 0, output: '' }
  }
  return Object.assign(run, { calls })
}

test('lists stale skills and a twg update', async () => {
  const run = fake({
    'npx -y skills check -g': { code: 0, output: '↑ alpha has an update\n\u001b[38;5;145m↑ beta has an update\u001b[0m\n' },
    'twg upgrade --check': { code: 0, output: 'twg 1.5.0 is available\n' }
  })
  const updates = await findUpdates(run)
  assert.deepEqual([updates?.skills, updates?.twg, updates?.any], [['alpha', 'beta'], true, true])
  assert.equal(updates?.tooltip(), 'Updates: 2 skill(s): alpha, beta · twg')
})

test('reports nothing when skills and twg are up to date', async () => {
  const run = fake({
    'npx -y skills check -g': { code: 0, output: '✓ All global skills are up to date\n' },
    'twg upgrade --check': { code: 0, output: 'twg is up to date (1.4.8)\n' }
  })
  const updates = await findUpdates(run)
  assert.equal(updates?.any, false)
  assert.equal(updates?.tooltip(), 'Skills and twg are up to date')
})

test('ignores twg when it is not installed', async () => {
  const run = fake({ 'npx -y skills check -g': { code: 0, output: '' }, 'twg upgrade --check': { code: 127, output: '' } })
  assert.equal((await findUpdates(run))?.twg, false)
})

test('returns undefined when the skills check fails', async () => {
  const run = fake({ 'npx -y skills check -g': { code: 1, output: 'network' }, 'twg upgrade --check': { code: 0, output: '' } })
  assert.equal(await findUpdates(run), undefined)
})

test('keeps the tooltip at 256 characters', () => {
  const names = Array.from({ length: 60 }, (_, index) => `skill-number-${index}`)
  assert.equal(new Updates(names, true).tooltip().length, 256)
})

test('applies the skills update before the twg upgrade', async () => {
  const run = fake({ 'npx -y skills update -g -y': { code: 0, output: '' }, 'twg upgrade -y': { code: 0, output: '' } })
  assert.equal(await applyUpdates(run), undefined)
  assert.deepEqual(run.calls, ['npx -y skills update -g -y', 'twg upgrade -y'])
})

test('returns the output of a failed update and skips a missing twg', async () => {
  const run = fake({ 'npx -y skills update -g -y': { code: 1, output: 'boom' }, 'twg upgrade -y': { code: 127, output: '' } })
  assert.match((await applyUpdates(run)) ?? '', /boom/)
})
