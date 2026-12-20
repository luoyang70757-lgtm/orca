import { describe, expect, it } from 'vitest'
import { getRepoCapabilities } from './repo-capabilities'
import type { Repo } from './repo-types'

function repo(overrides: Partial<Repo>): Repo {
  return {
    id: 'r1',
    path: '/tmp/r1',
    displayName: 'r1',
    badgeColor: '#000000',
    addedAt: 1,
    kind: 'git',
    ...overrides
  }
}

describe('getRepoCapabilities', () => {
  it('derives remote, local-only, and folder capability kinds', () => {
    expect(
      getRepoCapabilities(
        repo({
          gitRemoteIdentity: {
            canonicalKey: 'github.com/acme/app',
            remoteName: 'origin',
            remoteUrl: 'https://github.com/acme/app.git'
          }
        })
      )
    ).toMatchObject({ kind: 'remote', canCreateWorktree: true, hasRemote: true })
    expect(getRepoCapabilities(repo({}))).toMatchObject({
      kind: 'local',
      canCreateWorktree: true,
      hasRemote: false
    })
    expect(getRepoCapabilities(repo({ kind: 'folder' }))).toMatchObject({
      kind: 'folder',
      canCreateWorktree: false,
      canDeleteFromDisk: false
    })
  })
})
