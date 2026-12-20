import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Project, ProjectHostSetup } from '../../../../shared/project/project-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import {
  materializeCompanionMembersForWorktree,
  resolveProjectPrimaryMembersForWorktree,
  type ResolvedWorktreeMember
} from './project-worktree-companion-members'

const tempDirs: string[] = []

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'ignore' })
}

async function initRepo(repoPath: string, files: Record<string, string>): Promise<void> {
  await fs.mkdir(repoPath, { recursive: true })
  git(repoPath, 'init', '-b', 'main')
  git(repoPath, 'config', 'user.email', 'test@orca.local')
  git(repoPath, 'config', 'user.name', 'Orca Test')
  await fs.writeFile(path.join(repoPath, '.gitignore'), '.env\n', 'utf8')
  git(repoPath, 'add', '.gitignore')
  git(repoPath, 'commit', '-m', 'init')
  for (const [rel, content] of Object.entries(files)) {
    await fs.writeFile(path.join(repoPath, rel), content, 'utf8')
  }
}

function member(name: string, sourcePath: string): ResolvedWorktreeMember {
  return { memberId: name, displayName: name, kind: 'git', sourcePath, segment: name }
}

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
})

describe('materializeCompanionMembersForWorktree', () => {
  it('copies gitignored .worktreeinclude entries into companion checkouts', async () => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'orca-companion-')))
    tempDirs.push(root)
    const apiPath = path.join(root, 'api')
    const webPath = path.join(root, 'web')
    await initRepo(apiPath, {})
    await initRepo(webPath, {
      '.env': 'FROM=web\n',
      'notes.txt': 'not ignored\n',
      '.worktreeinclude': '.env\nnotes.txt\n'
    })
    const taskRoot = path.join(root, 'task')
    const anchorCheckout = path.join(taskRoot, 'api')
    git(apiPath, 'worktree', 'add', '-b', 'feat/env', anchorCheckout)

    await materializeCompanionMembersForWorktree({
      plan: {
        projectId: 'proj',
        anchor: member('api', apiPath),
        companions: [member('web', webPath)]
      },
      taskRootPath: taskRoot,
      anchorCheckoutPath: anchorCheckout,
      branchName: 'feat/env'
    })

    expect(await fs.readFile(path.join(taskRoot, 'web', '.env'), 'utf8')).toBe('FROM=web\n')
    await expect(fs.lstat(path.join(taskRoot, 'web', 'notes.txt'))).rejects.toMatchObject({
      code: 'ENOENT'
    })
  })

  it('skips a companion whose source directory is missing and reports a warning', async () => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'orca-companion-')))
    tempDirs.push(root)
    const apiPath = path.join(root, 'api')
    await initRepo(apiPath, {})
    const taskRoot = path.join(root, 'task')
    const anchorCheckout = path.join(taskRoot, 'api')
    git(apiPath, 'worktree', 'add', '-b', 'feat/missing', anchorCheckout)

    const result = await materializeCompanionMembersForWorktree({
      plan: {
        projectId: 'proj',
        anchor: member('api', apiPath),
        companions: [member('gone', path.join(root, 'gone'))]
      },
      taskRootPath: taskRoot,
      anchorCheckoutPath: anchorCheckout,
      branchName: 'feat/missing'
    })

    expect(result.members.map((memberItem) => memberItem.memberId)).toEqual(['api'])
    expect(result.staleBaseWarning).toContain('Skipped unavailable project member: gone.')
    await expect(fs.lstat(path.join(taskRoot, 'gone'))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('resolves a slashed member base override that exists only as a remote-tracking branch', async () => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'orca-companion-')))
    tempDirs.push(root)
    const apiPath = path.join(root, 'api')
    const upstreamPath = path.join(root, 'web-upstream')
    const webPath = path.join(root, 'web')
    await Promise.all([initRepo(apiPath, {}), initRepo(upstreamPath, {})])
    git(upstreamPath, 'checkout', '-b', 'feature/foo')
    git(upstreamPath, 'commit', '--allow-empty', '-m', 'feature')
    git(upstreamPath, 'checkout', 'main')
    git(root, 'clone', upstreamPath, webPath)
    const taskRoot = path.join(root, 'task')
    const anchorCheckout = path.join(taskRoot, 'api')
    git(apiPath, 'worktree', 'add', '-b', 'feat/x', anchorCheckout)

    await materializeCompanionMembersForWorktree({
      plan: {
        projectId: 'proj',
        anchor: member('api', apiPath),
        companions: [{ ...member('web', webPath), defaultBaseBranch: 'main' }]
      },
      taskRootPath: taskRoot,
      anchorCheckoutPath: anchorCheckout,
      branchName: 'feat/x',
      memberBaseBranches: { web: 'feature/foo' }
    })

    const revParse = (cwd: string, ref: string): string =>
      execFileSync('git', ['rev-parse', ref], { cwd, encoding: 'utf8' }).trim()
    expect(revParse(path.join(taskRoot, 'web'), 'HEAD')).toBe(
      revParse(webPath, 'origin/feature/foo')
    )
  })

  it('rejects an unresolvable member base override and rolls back created companions', async () => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'orca-companion-')))
    tempDirs.push(root)
    const apiPath = path.join(root, 'api')
    const webPath = path.join(root, 'web')
    const docsPath = path.join(root, 'docs')
    await Promise.all([initRepo(apiPath, {}), initRepo(webPath, {}), initRepo(docsPath, {})])
    const taskRoot = path.join(root, 'task')
    const anchorCheckout = path.join(taskRoot, 'api')
    git(apiPath, 'worktree', 'add', '-b', 'feat/x', anchorCheckout)

    await expect(
      materializeCompanionMembersForWorktree({
        plan: {
          projectId: 'proj',
          anchor: member('api', apiPath),
          companions: [
            { ...member('web', webPath), defaultBaseBranch: 'main' },
            { ...member('docs', docsPath), defaultBaseBranch: 'main' }
          ]
        },
        taskRootPath: taskRoot,
        anchorCheckoutPath: anchorCheckout,
        branchName: 'feat/x',
        memberBaseBranches: { web: '  ', docs: 'typo-branch' }
      })
    ).rejects.toThrow('Base branch "typo-branch" was not found in project member "docs"')

    await expect(fs.lstat(path.join(taskRoot, 'web'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(fs.lstat(path.join(taskRoot, 'docs'))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(() => git(webPath, 'show-ref', '--verify', 'refs/heads/feat/x')).toThrow()
    expect(() => git(docsPath, 'show-ref', '--verify', 'refs/heads/feat/x')).toThrow()
  })
})

function makeRepo(id: string, repoPath: string): Repo {
  return { id, path: repoPath, displayName: id, badgeColor: '#000000', addedAt: 1, kind: 'git' }
}

function makeSetup(): ProjectHostSetup {
  return {
    id: 'setup-a',
    projectId: 'proj',
    repoId: 'repo-a',
    hostId: 'local',
    displayName: 'a',
    path: '/projects/a',
    setupState: 'ready',
    setupMethod: 'legacy-repo',
    createdAt: 1,
    updatedAt: 1
  }
}

function makeProject(sourceRepoIds: string[], members: Project['members']): Project {
  return {
    id: 'proj',
    displayName: 'proj',
    badgeColor: '#000000',
    sourceRepoIds,
    members,
    createdAt: 1,
    updatedAt: 1
  }
}

describe('resolveProjectPrimaryMembersForWorktree', () => {
  it('skips unavailable project members instead of failing worktree creation', () => {
    const mainRepo = makeRepo('repo-a', '/projects/a')
    const companionRepo = makeRepo('repo-b', '/projects/b')
    const store = {
      getProjectHostSetups: () => [makeSetup()],
      getProjects: () => [
        makeProject(
          ['repo-a', 'repo-b'],
          [
            {
              id: 'ma',
              displayName: 'a',
              kind: 'git',
              repoId: 'repo-a',
              sourcePath: '/projects/a'
            },
            {
              id: 'mb',
              displayName: 'b',
              kind: 'git',
              repoId: 'repo-b',
              sourcePath: '/projects/b'
            },
            {
              id: 'm-stale',
              displayName: 'stale-member',
              kind: 'git',
              repoId: 'repo-gone',
              sourcePath: '/projects/gone'
            }
          ]
        )
      ],
      getRepos: () => [mainRepo, companionRepo],
      getRepo: (id: string) =>
        id === 'repo-a' ? mainRepo : id === 'repo-b' ? companionRepo : undefined
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const plan = resolveProjectPrimaryMembersForWorktree(store, mainRepo)
      expect(plan?.anchor.repoId).toBe('repo-a')
      expect(plan?.companions.map((memberItem) => memberItem.repoId)).toEqual(['repo-b'])
      expect(plan?.warning).toContain('stale-member')
    } finally {
      warn.mockRestore()
    }
  })

  it('returns null when only stale companions remain', () => {
    const mainRepo = makeRepo('repo-a', '/projects/a')
    const store = {
      getProjectHostSetups: () => [makeSetup()],
      getProjects: () => [
        makeProject(
          ['repo-a'],
          [
            {
              id: 'ma',
              displayName: 'a',
              kind: 'git',
              repoId: 'repo-a',
              sourcePath: '/projects/a'
            },
            {
              id: 'm-stale',
              displayName: 'stale-member',
              kind: 'git',
              repoId: 'repo-gone',
              sourcePath: '/projects/gone'
            }
          ]
        )
      ],
      getRepos: () => [mainRepo],
      getRepo: (id: string) => (id === 'repo-a' ? mainRepo : undefined)
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      expect(resolveProjectPrimaryMembersForWorktree(store, mainRepo)).toBeNull()
    } finally {
      warn.mockRestore()
    }
  })
})
