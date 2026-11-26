import { spawn } from 'node:child_process'

export type CommandResult = { code: number; output: string }

export type RunCommand = (file: string, args: readonly string[]) => Promise<CommandResult>

const TEN_MINUTES = 10 * 60_000

export const runCommand: RunCommand = (file, args) =>
  new Promise((resolve) => {
    const child = spawn(file, [...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    const timer = setTimeout(() => child.kill(), TEN_MINUTES)
    let output = ''
    const collect = (chunk: string): void => {
      output += chunk
    }
    const finish = (code: number): void => {
      clearTimeout(timer)
      resolve({ code, output })
    }
    child.stdout.setEncoding('utf8').on('data', collect)
    child.stderr.setEncoding('utf8').on('data', collect)
    child.on('error', () => finish(127))
    child.on('close', (code) => finish(code ?? 1))
  })
