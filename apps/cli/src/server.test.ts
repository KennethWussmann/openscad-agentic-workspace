import { describe, expect, it } from 'vitest'
import { browseHost, viewerUrl, viteLaunch } from './server.ts'

describe('viewerUrl', () => {
  it('uses the configured host', () => {
    expect(viewerUrl({ host: 'localhost', port: 5180 })).toBe('http://localhost:5180/')
    expect(viewerUrl({ host: '192.168.1.5', port: 5181 }, 'a b')).toBe('http://192.168.1.5:5181/?project=a%20b')
  })

  it('prints localhost for wildcard bind addresses', () => {
    expect(viewerUrl({ host: '0.0.0.0', port: 5180 })).toBe('http://localhost:5180/')
    expect(viewerUrl({ host: '::', port: 5180 })).toBe('http://localhost:5180/')
  })

  it('brackets IPv6 hosts', () => {
    expect(browseHost('::1')).toBe('[::1]')
  })
})

describe('viteLaunch', () => {
  it('hands the configured host to the spawned dev server', () => {
    const launch = viteLaunch({ workspace: '/w', config: '/c.yaml' } as never, '0.0.0.0', 5190)
    expect(launch.args).toEqual(['--host', '0.0.0.0', '--port', '5190', '--strictPort'])
    expect(launch.env.SCAD_SERVER_HOST).toBe('0.0.0.0')
  })
})
