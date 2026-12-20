import { getRepoExecutionHostId, LOCAL_EXECUTION_HOST_ID } from '../execution-host/execution-host'
import {
  getRuntimePathBasename,
  isPathInsideOrEqual,
  isRuntimePathAbsolute,
  isWindowsAbsolutePathLike,
  resolveRuntimePath
} from '../file-access/cross-platform-path'
import type { Project, ProjectHostSetup } from '../project/project-types'
import type { Repo } from '../repository/repo-types'
import { getRepoCapabilities } from '../repository/repo-capabilities'
import { recommendSafeWorkspaceDir } from '../worktree/paths/workspace-dir-recommendation'

export type WorktreeDirInsideRepoIssue = {
  code: 'worktree-dir-inside-repo'
  severity: 'warning'
  repoId: string
  repoName: string
  repoPath: string
  worktreeRoot: string
  recommendedWorkspaceDir: string
}

export type StaleProjectMemberIssue = {
  code: 'stale-project-member'
  severity: 'warning'
  projectId: string
  projectName: string
  memberId: string
  memberName: string
  repoId: string
}

export type StaleHostSetupIssue = {
  code: 'stale-host-setup'
  severity: 'warning'
  projectId: string
  projectName: string
  setupId: string
  hostId: string
  repoId: string
  displayName: string
}

export type WorkspaceHealthIssue =
  | WorktreeDirInsideRepoIssue
  | StaleProjectMemberIssue
  | StaleHostSetupIssue

export type WorkspaceHealthReport = {
  checkedRepos: number
  checkedProjects: number
  issues: WorkspaceHealthIssue[]
}

function resolveWorktreeRootForHealth(
  repo: Repo,
  workspaceDir: string,
  nestWorkspaces: boolean
): string | null {
  const rawBase = repo.worktreeBasePath?.trim() || workspaceDir.trim()
  if (!rawBase) {
    return null
  }
  const flavor =
    isWindowsAbsolutePathLike(repo.path) || isWindowsAbsolutePathLike(rawBase) ? 'windows' : 'posix'
  if (!isRuntimePathAbsolute(rawBase, flavor)) {
    return null
  }
  const resolvedBase = resolveRuntimePath(repo.path, rawBase, flavor)
  if (!nestWorkspaces) {
    return resolvedBase
  }
  const repoName = getRuntimePathBasename(repo.path, flavor).replace(/\.git$/, '')
  return `${resolvedBase.replace(/\/+$/, '')}/${repoName}`
}

/** Read-only workspace health checks shared by the settings panel and tests. */
export function diagnoseWorkspaceHealth(args: {
  repos: readonly Repo[]
  projects: readonly Project[]
  projectHostSetups: readonly ProjectHostSetup[]
  workspaceDir: string
  nestWorkspaces: boolean
}): WorkspaceHealthReport {
  const { repos, projects, projectHostSetups, workspaceDir, nestWorkspaces } = args
  const issues: WorkspaceHealthIssue[] = []
  const repoIds = new Set(repos.map((repo) => repo.id))
  let checkedRepos = 0

  for (const repo of repos) {
    const capabilities = getRepoCapabilities(repo)
    if (!capabilities.isGit || getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    checkedRepos += 1
    const worktreeRoot = resolveWorktreeRootForHealth(repo, workspaceDir, nestWorkspaces)
    if (worktreeRoot && isPathInsideOrEqual(repo.path, worktreeRoot)) {
      issues.push({
        code: 'worktree-dir-inside-repo',
        severity: 'warning',
        repoId: repo.id,
        repoName: repo.displayName,
        repoPath: repo.path,
        worktreeRoot,
        recommendedWorkspaceDir:
          recommendSafeWorkspaceDir(workspaceDir, [repo.path]) ?? `${workspaceDir}-workspaces`
      })
    }
  }

  const projectNameById = new Map(projects.map((project) => [project.id, project.displayName]))
  for (const project of projects) {
    for (const member of project.members ?? []) {
      if (member.repoId && !repoIds.has(member.repoId)) {
        issues.push({
          code: 'stale-project-member',
          severity: 'warning',
          projectId: project.id,
          projectName: project.displayName,
          memberId: member.id,
          memberName: member.displayName,
          repoId: member.repoId
        })
      }
    }
  }

  for (const setup of projectHostSetups) {
    if (!setup.repoId) {
      continue
    }
    const registered = repos.some(
      (repo) => repo.id === setup.repoId && getRepoExecutionHostId(repo) === setup.hostId
    )
    if (!registered) {
      issues.push({
        code: 'stale-host-setup',
        severity: 'warning',
        projectId: setup.projectId,
        projectName: projectNameById.get(setup.projectId) ?? setup.projectId,
        setupId: setup.id,
        hostId: setup.hostId,
        repoId: setup.repoId,
        displayName: setup.displayName
      })
    }
  }

  return { checkedRepos, checkedProjects: projects.length, issues }
}
