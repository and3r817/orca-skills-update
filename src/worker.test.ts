import { assert, mountWorker, test } from 'orca/testing'
import type { TestWorker } from 'orca/testing'
import type { CommandResult, RunCommand } from './run-command'
import { createWorker } from './worker'

const DAY = 24 * 60 * 60_000

type Item = { id: string; text: string; icon?: string; tooltip?: string }
type Answers = Record<string, CommandResult | (() => Promise<CommandResult>)>
type FakeRun = RunCommand & { calls: string[] }

const stale: Answers = {
  'npx -y skills check -g': { code: 0, output: '↑ alpha has an update\n' },
  'twg upgrade --check': { code: 0, output: 'twg 1.5.0 is available\n' }
}
const fresh: Answers = {
  'npx -y skills check -g': { code: 0, output: '✓ All global skills are up to date\n' },
  'twg upgrade --check': { code: 0, output: 'twg is up to date (1.4.8)\n' }
}
const offline: Answers = { ...fresh, 'npx -y skills check -g': { code: 1, output: 'network' } }
const updated: Answers = {
  'npx -y skills update -g -y': { code: 0, output: '' },
  'twg upgrade -y': { code: 0, output: '' }
}
const brokenUpdate: Answers = { ...updated, 'npx -y skills update -g -y': { code: 1, output: 'boom' } }

function fake(answers: Answers): FakeRun {
  const calls: string[] = []
  const run = async (file: string, args: readonly string[]): Promise<CommandResult> => {
    const line = [file, ...args].join(' ')
    calls.push(line)
    const answer = answers[line] ?? { code: 0, output: '' }
    return typeof answer === 'function' ? answer() : answer
  }
  return Object.assign(run, { calls })
}

function slow(): { run: FakeRun; finish: () => void } {
  let finish = (): void => {}
  const done = new Promise<CommandResult>((resolve) => {
    finish = () => resolve({ code: 0, output: '' })
  })
  return { run: fake({ ...stale, 'npx -y skills update -g -y': () => done }), finish: () => finish() }
}

const last = (worker: TestWorker): Item | undefined => worker.host.callsOf('statusBar.update').at(-1) as Item | undefined

async function until(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200 && !condition(); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.equal(condition(), true)
}

test('start shows the download icon and lists the updates', async () => {
  const worker = await mountWorker(createWorker(fake(stale), DAY))
  await until(() => last(worker)?.icon === 'download')
  assert.deepEqual(last(worker), { id: 'skills', text: 'Skills', icon: 'download', tooltip: 'Updates: 1 skill(s): alpha · twg' })
  await worker.deactivate()
})

test('start shows the refresh icon when all is up to date', async () => {
  const worker = await mountWorker(createWorker(fake(fresh), DAY))
  await until(() => last(worker)?.tooltip === 'Skills and twg are up to date')
  assert.equal(last(worker)?.icon, 'refresh')
  await worker.deactivate()
})

test('a failed check shows the check-failed tooltip', async () => {
  const worker = await mountWorker(createWorker(fake(offline), DAY))
  await until(() => last(worker)?.tooltip === 'Update check failed — orca plugin logs')
  assert.equal(last(worker)?.icon, 'refresh')
  await worker.deactivate()
})

test('a click updates, then checks again', async () => {
  const run = fake({ ...stale, ...updated })
  const worker = await mountWorker(createWorker(run, DAY))
  await worker.command('skills.update')
  assert.deepEqual(run.calls.slice(-4), ['npx -y skills update -g -y', 'twg upgrade -y', 'npx -y skills check -g', 'twg upgrade --check'])
  assert.ok(worker.host.callsOf('statusBar.update').some((call) => (call as Item).tooltip === 'Updating…'))
  await worker.deactivate()
})

test('a second click during an update returns busy', async () => {
  const slowUpdate = slow()
  const worker = await mountWorker(createWorker(slowUpdate.run, DAY))
  const first = worker.command('skills.update')
  assert.equal(await worker.command('skills.update'), 'busy')
  slowUpdate.finish()
  await first
  await worker.deactivate()
})

test('a click during a running check waits for it, so the old result does not win', async () => {
  let releaseCheck = (): void => {}
  const startCheck = new Promise<CommandResult>((resolve) => {
    releaseCheck = () => resolve({ code: 0, output: '↑ alpha has an update\n' })
  })
  let skillChecks = 0
  const run = fake({
    ...fresh,
    ...updated,
    'npx -y skills check -g': () => {
      skillChecks += 1
      return skillChecks === 1 ? startCheck : Promise.resolve({ code: 0, output: '' })
    }
  })
  const worker = await mountWorker(createWorker(run, DAY))
  const click = worker.command('skills.update')
  await new Promise((resolve) => setTimeout(resolve, 20))
  releaseCheck()
  await click
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(last(worker)?.tooltip, 'Skills and twg are up to date')
  await worker.deactivate()
})

test('a failed update keeps the download icon and logs the output', async () => {
  const worker = await mountWorker(createWorker(fake({ ...stale, ...brokenUpdate }), DAY))
  await worker.command('skills.update')
  await until(() => last(worker)?.tooltip === 'Update failed — orca plugin logs')
  assert.equal(last(worker)?.icon, 'download')
  assert.ok(worker.logs.some((line) => line.includes('boom')))
  await worker.deactivate()
})

test('checks again after the interval', async () => {
  const run = fake(fresh)
  const worker = await mountWorker(createWorker(run, 20))
  await until(() => run.calls.filter((call) => call === 'npx -y skills check -g').length >= 2)
  await worker.deactivate()
})
