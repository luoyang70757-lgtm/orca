import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Repo } from '../../../shared/repository/repo-types'
import { initializeFolderRepoAsGit } from './folder-repo-git-init'

const tempDirs: string[] = []

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
})

describe('initializeFolderRepoAsGit', () => {
  it('initializes Git, writes .gitignore when absent, and commits existing files', async () => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'orca-folder-init-')))
    tempDirs.push(root)
    await fs.writeFile(path.join(root, 'notes.txt'), 'hello\n', 'utf8')
    const repo: Repo = {
      id: 'folder-1',
      path: root,
      displayName: 'notes',
      badgeColor: '#000000',
      addedAt: 1,
      kind: 'folder'
    }
    const updates = await initializeFolderRepoAsGit({ getAllWorktreeMeta: () => ({}) }, repo)
    expect(updates).toMatchObject({ kind: 'git', folderUpgradeGitRootPath: root })
    expect(await fs.readFile(path.join(root, '.gitignore'), 'utf8')).toContain('node_modules/')
    const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    expect(tracked).toContain('notes.txt')
  })
})
