import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import type { Paths } from '@scad/core'
import { APP_ID, createApiClient, type Health, PROJECT_PARAM } from '@scad/protocol'

export type ServerTarget = { host: string; port: number }
export type ServerInfo = { host: string; port: number; pid: number; started: boolean }

const WILDCARD_HOSTS = new Set(['0.0.0.0', '::', '[::]'])

const PORT_RANGE = 10

const readState = (paths: Paths): { port: number } | null => {
  try {
    return JSON.parse(readFileSync(paths.serverState, 'utf8')) as { port: number }
  } catch {
    return null
  }
}

export const browseHost = (host: string) => {
  if (WILDCARD_HOSTS.has(host)) return 'localhost'
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
}

export const viewerApi = (server: ServerTarget) => createApiClient(`http://${browseHost(server.host)}:${server.port}`)

export const health = (server: ServerTarget): Promise<Health | null> =>
  viewerApi(server)
    .health(AbortSignal.timeout(800))
    .catch(() => null)

const ours = (paths: Paths, h: Health | null) =>
  h !== null && h.app === APP_ID && path.resolve(h.workspace) === path.resolve(paths.workspace)

const isFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.listen(port, () => srv.close(() => resolve(true)))
  })

export const findServer = async (paths: Paths, target: ServerTarget): Promise<ServerInfo | null> => {
  const { host, port: basePort } = target
  const recorded = readState(paths)?.port
  const ports = [...new Set([recorded, ...Array.from({ length: PORT_RANGE }, (_, i) => basePort + i)])].filter(
    (p): p is number => typeof p === 'number',
  )
  for (const port of ports) {
    const h = await health({ host, port })
    if (ours(paths, h)) return { host, port, pid: (h as Health).pid, started: false }
  }
  return null
}

export const viteLaunch = (paths: Paths, host: string, port: number) => ({
  args: ['--host', host, '--port', String(port), '--strictPort'],
  env: { SCAD_WORKSPACE: paths.workspace, SCAD_CONFIG: paths.config, SCAD_SERVER_HOST: host },
})

export const ensureServer = async (paths: Paths, target: ServerTarget): Promise<ServerInfo> => {
  const { host, port: basePort } = target
  const running = await findServer(paths, target)
  if (running) return running
  let port: number | null = null
  for (let i = 0; i < PORT_RANGE; i++) {
    if (await isFree(basePort + i)) {
      port = basePort + i
      break
    }
  }
  if (port === null) throw new Error(`No free port in ${basePort}-${basePort + PORT_RANGE - 1} for the dev server`)
  const web = path.join(paths.root, 'apps', 'web')
  const vite = path.join(web, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(vite)) throw new Error('Vite is not installed. Run `pnpm install` in the repository root.')
  mkdirSync(paths.workspace, { recursive: true })
  const log = openSync(paths.serverLog, 'a')
  const launch = viteLaunch(paths, host, port)
  const child = spawn(process.execPath, [vite, ...launch.args], {
    cwd: web,
    detached: true,
    stdio: ['ignore', log, log],
    env: { ...process.env, ...launch.env },
    windowsHide: true,
  })
  child.unref()
  writeFileSync(paths.serverState, JSON.stringify({ port, pid: child.pid }))
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    const h = await health({ host, port })
    if (ours(paths, h)) return { host, port, pid: (h as Health).pid, started: true }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`Dev server did not come up on port ${port}, see ${paths.serverLog}`)
}

export const stopServer = async (paths: Paths, target: ServerTarget) => {
  const running = await findServer(paths, target)
  if (!running) return null
  process.kill(running.pid)
  return running
}

export const viewerUrl = (server: ServerTarget, project?: string) =>
  `http://${browseHost(server.host)}:${server.port}/${project ? `?${PROJECT_PARAM}=${encodeURIComponent(project)}` : ''}`

export const openBrowser = (url: string) => {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]]
        : ['xdg-open', [url]]
  const child = spawn(cmd, args as string[], { detached: true, stdio: 'ignore', windowsHide: true })
  child.on('error', () => undefined)
  child.unref()
}
