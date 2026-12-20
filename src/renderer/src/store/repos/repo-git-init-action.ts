import type { StateCreator } from 'zustand'
import type { AppState } from '../types'
import type { Repo } from '../../../../shared/repository/repo-types'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'
import {
  getRepoExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { repoMatchesHostIdentity } from './repo-host-identity'
import { adoptFromEndpoint } from '../host-catalog/endpoint-catalog-adoption'
import { getProjectSetupRuntimeTarget } from '../projects/project-host-routing'
import { mergeProjectCompatibilityForHostRepoChange } from './repo-catalog-identity'

export function createInitializeRepoGitAction(
  set: Parameters<StateCreator<AppState>>[0],
  get: Parameters<StateCreator<AppState>>[1]
): (repoId: string, options?: { hostId?: ExecutionHostId }) => Promise<boolean> {
  return async (repoId, options) => {
    const state = get()
    const ownerRepo = state.repos.find(
      (repo) =>
        repo.id === repoId &&
        (!options?.hostId || repoMatchesHostIdentity(repo, repoId, options.hostId))
    )
    if (!ownerRepo) {
      return false
    }
    const ownerHostId = getRepoExecutionHostId(ownerRepo)
    const target = getProjectSetupRuntimeTarget(ownerHostId)
    try {
      const updatedRepo =
        target.kind === 'local'
          ? await window.api.repos.initGit({ repoId, hostId: ownerHostId })
          : (
              await callRuntimeRpc<{ repo: Repo }>(
                target,
                'repo.initGit',
                { repo: repoId },
                { timeoutMs: 120_000 }
              )
            ).repo
      if (!updatedRepo) {
        return false
      }
      set((s) => {
        const nextRepos = s.repos.map((repo) =>
          repoMatchesHostIdentity(repo, repoId, ownerHostId)
            ? adoptFromEndpoint(target, { kind: 'repo', row: updatedRepo })
            : repo
        )
        return {
          repos: nextRepos,
          ...mergeProjectCompatibilityForHostRepoChange({
            previous: { projects: s.projects, projectHostSetups: s.projectHostSetups },
            nextRepos,
            hostId: ownerHostId
          }),
          folderWorkspacePathStatuses: {}
        }
      })
      void get().fetchWorktrees(repoId, { executionHostId: ownerHostId })
      return true
    } catch (err) {
      console.error('Failed to initialize Git repository:', err)
      return false
    }
  }
}
