import { describe, expect, it } from 'vitest'
import { diagnoseWorkspaceHealth } from './workspace-health'
import type { Repo } from '../repository/repo-types'
import type { Project, ProjectHostSetup } from '../project/project-types'

function makeRepo(overrides: Partial<Repo>): Repo {
  return {
    id: 'repo-1',
    path: '/Users/me/orca/app',
    displayName: 'app',
    badgeColor: '#000000',
    addedAt: 1,
    kind: 'git',
    ...overrides
  }
}

function makeSetup(overrides: Partial<ProjectHostSetup> = {}): ProjectHostSetup {
  return {
    id: 'setup-1',
    projectId: 'proj-1',
    repoId: 'repo-1',
    hostId: 'local',
    path: '/Users/me/orca/app',
    displayName: 'app',
    setupState: 'ready',
    setupMethod: 'legacy-repo',
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

describe('diagnoseWorkspaceHealth', () => {
  it('reports a nested worktree directory but allows a separate workspace root', () => {
    const repo = makeRepo({})
    const report = diagnoseWorkspaceHealth({
      repos: [repo],
      projects: [],
      projectHostSetups: [],
      workspaceDir: '/Users/me/orca',
      nestWorkspaces: true
    })
    expect(report.issues).toEqual([
      expect.objectContaining({
        code: 'worktree-dir-inside-repo',
        repoId: 'repo-1',
        worktreeRoot: '/Users/me/orca/app',
        recommendedWorkspaceDir: '/Users/me/orca-workspaces'
      })
    ])

    expect(
      diagnoseWorkspaceHealth({
        repos: [repo],
        projects: [],
        projectHostSetups: [],
        workspaceDir: '/Users/me/orca/workspaces',
        nestWorkspaces: true
      }).issues
    ).toEqual([])
    expect(
      diagnoseWorkspaceHealth({
        repos: [repo],
        projects: [],
        projectHostSetups: [],
        workspaceDir: '/Users/me/orca',
        nestWorkspaces: false
      }).issues
    ).toEqual([])
  })

  it('flags unregistered project members and host setups while preserving valid ones', () => {
    const repo = makeRepo({})
    const project: Project = {
      id: 'proj-1',
      displayName: 'Project',
      badgeColor: '#000000',
      sourceRepoIds: ['repo-1'],
      members: [
        { id: 'm-valid', displayName: 'app', kind: 'git', repoId: 'repo-1' },
        { id: 'm-stale', displayName: 'gone', kind: 'git', repoId: 'repo-missing' }
      ],
      createdAt: 1,
      updatedAt: 1
    }
    const report = diagnoseWorkspaceHealth({
      repos: [repo],
      projects: [project],
      projectHostSetups: [makeSetup(), makeSetup({ id: 'setup-2', repoId: 'repo-gone' })],
      workspaceDir: '/Users/me/workspaces',
      nestWorkspaces: true
    })
    expect(report.issues.map((issue) => issue.code)).toEqual([
      'stale-project-member',
      'stale-host-setup'
    ])
  })
})
