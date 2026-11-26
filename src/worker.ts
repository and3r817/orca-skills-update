import type { OrcaWorkerApi } from 'orca/worker'
import { runCommand } from './run-command'
import type { RunCommand } from './run-command'
import { applyUpdates, findUpdates } from './updates'

const DAY = 24 * 60 * 60_000
const ITEM = 'skills'
const COMMAND = 'skills.update'
const UPDATE_FAILED = 'Update failed — orca plugin logs'
const CHECK_FAILED = 'Update check failed — orca plugin logs'

type Look = { icon?: 'download' | 'refresh'; tooltip: string }

export function createWorker(
  run: RunCommand,
  every: number
): { default: (orca: OrcaWorkerApi) => void; deactivate: () => void } {
  let timer: ReturnType<typeof setInterval> | undefined
  const activate = (orca: OrcaWorkerApi): void => {
    if (process.platform === 'win32') {
      orca.log('orca-skills-update runs on macOS and Linux only')
      return
    }
    const show = (look: Look): Promise<unknown> => orca.host.call('statusBar.update', { id: ITEM, text: 'Skills', ...look })
    let busy = false
    let checking: Promise<string> | undefined

    const check = (): Promise<string> => {
      checking = findAndShow()
      return checking
    }

    const findAndShow = async (): Promise<string> => {
      const updates = await findUpdates(run)
      if (!updates) {
        orca.log('update check failed')
        await show({ icon: 'refresh', tooltip: CHECK_FAILED })
        return CHECK_FAILED
      }
      const tooltip = updates.tooltip()
      await show({ icon: updates.any ? 'download' : 'refresh', tooltip })
      return tooltip
    }

    const update = async (): Promise<string> => {
      if (busy) return 'busy'
      busy = true
      try {
        await checking
        await show({ tooltip: 'Updating…' })
        const failure = await applyUpdates(run)
        if (!failure) return await check()
        orca.log(`update failed\n${failure}`)
        await show({ icon: 'download', tooltip: UPDATE_FAILED })
        return UPDATE_FAILED
      } finally {
        busy = false
      }
    }

    orca.commands.register(COMMAND, update)
    void check()
    timer = setInterval(() => {
      if (!busy) void check()
    }, every)
  }
  const deactivate = (): void => clearInterval(timer)
  return { default: activate, deactivate }
}

const worker = createWorker(runCommand, DAY)

export default worker.default
export const deactivate = worker.deactivate
