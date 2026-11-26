import type { CommandResult, RunCommand } from './run-command'

const TOOLTIP_LIMIT = 256
const OUTPUT_TAIL = 2000
const MISSING = 127
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g
const STALE_SKILL = /^↑ (\S+) has an update$/gm

export class Updates {
  constructor(
    readonly skills: readonly string[],
    readonly twg: boolean
  ) {}

  get any(): boolean {
    return this.skills.length > 0 || this.twg
  }

  tooltip(): string {
    if (!this.any) return 'Skills and twg are up to date'
    const skills = this.skills.length > 0 ? [`${this.skills.length} skill(s): ${this.skills.join(', ')}`] : []
    const parts = [...skills, ...(this.twg ? ['twg'] : [])]
    return `Updates: ${parts.join(' · ')}`.slice(0, TOOLTIP_LIMIT)
  }
}

const plain = (result: CommandResult): string => result.output.replace(ANSI, '')

export async function findUpdates(run: RunCommand): Promise<Updates | undefined> {
  const [skills, twg] = await Promise.all([
    run('npx', ['-y', 'skills', 'check', '-g']),
    run('twg', ['upgrade', '--check'])
  ])
  if (skills.code !== 0) return undefined
  const names = [...plain(skills).matchAll(STALE_SKILL)].map((match) => match[1])
  return new Updates(names, twg.code === 0 && !plain(twg).includes('twg is up to date'))
}

export async function applyUpdates(run: RunCommand): Promise<string | undefined> {
  const skills = await run('npx', ['-y', 'skills', 'update', '-g', '-y'])
  const twg = await run('twg', ['upgrade', '-y'])
  const failed = [
    ...(skills.code !== 0 ? [`npx skills update:\n${plain(skills).slice(-OUTPUT_TAIL)}`] : []),
    ...(twg.code !== 0 && twg.code !== MISSING ? [`twg upgrade:\n${plain(twg).slice(-OUTPUT_TAIL)}`] : [])
  ]
  return failed.length > 0 ? failed.join('\n') : undefined
}
