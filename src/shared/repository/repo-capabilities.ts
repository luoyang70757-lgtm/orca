import { getRepoKind } from './repo-kind'
import type { Repo } from './repo-types'
import { hasProjectRemoteIdentity } from '../project/host-setup/project-host-setup-projection'

export type RepoCapabilityKind = 'remote' | 'local' | 'folder'

export type RepoCapabilities = {
  kind: RepoCapabilityKind
  isGit: boolean
  isFolder: boolean
  hasRemote: boolean
  canCreateWorktree: boolean
  canDeleteFromDisk: boolean
}

/** Derived capabilities keep UI and main-process branches from each re-deriving folder/git/remote rules. */
export function getRepoCapabilities(
  repo: Pick<Repo, 'kind' | 'gitRemoteIdentity' | 'upstream' | 'repoIcon'>
): RepoCapabilities {
  if (getRepoKind(repo) === 'folder') {
    return {
      kind: 'folder',
      isGit: false,
      isFolder: true,
      hasRemote: false,
      canCreateWorktree: false,
      canDeleteFromDisk: false
    }
  }
  const hasRemote = hasProjectRemoteIdentity(repo)
  return {
    kind: hasRemote ? 'remote' : 'local',
    isGit: true,
    isFolder: false,
    hasRemote,
    canCreateWorktree: true,
    canDeleteFromDisk: true
  }
}
