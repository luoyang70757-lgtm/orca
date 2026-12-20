import { access, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Repo } from '../../../shared/repository/repo-types'
import { isFolderRepo } from '../../../shared/repository/repo-kind'
import type { Store } from '../../persistence/loading-store/store'
import { getRepoRoutingConnectionId } from '../../../shared/execution-host/execution-host'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import { findExtraFolderWorkspaceIds } from './folder-workspace-meta-presence'

export type FolderRepoGitInitUpdates = Pick<
  Repo,
  'kind' | 'folderUpgradeGitRootPath' | 'externalWorktreeVisibility'
>

/** Initialize a folder project as a Git repository and stage its existing files in an initial commit. */
export async function initializeFolderRepoAsGit(
  store: Pick<Store, 'getAllWorktreeMeta'>,
  repo: Repo
): Promise<FolderRepoGitInitUpdates> {
  if (!isFolderRepo(repo)) {
    throw new Error('This project is already a Git repository.')
  }
  if (getRepoRoutingConnectionId(repo)) {
    throw new Error('Initializing Git is only supported for local folder projects.')
  }
  if (findExtraFolderWorkspaceIds(repo, store.getAllWorktreeMeta()).length > 0) {
    throw new Error(
      'Remove additional folder workspaces from this project before initializing Git.'
    )
  }
  const pathExists = (path: string): Promise<boolean> =>
    access(path).then(
      () => true,
      () => false
    )
  const gitDir = join(repo.path, '.git')
  const existed = await pathExists(gitDir)
  if (!existed) {
    const execOptions = { cwd: repo.path, hostGit: true as const }
    try {
      await gitExecFileAsync(['init'], execOptions)
      const gitignore = join(repo.path, '.gitignore')
      if (!(await pathExists(gitignore))) {
        await writeFile(gitignore, 'node_modules/\n.DS_Store\n', 'utf8')
      }
      await gitExecFileAsync(['add', '-A'], execOptions)
      await gitExecFileAsync(['commit', '--allow-empty', '-m', 'Initial commit'], execOptions)
    } catch (error) {
      await rm(gitDir, { recursive: true, force: true }).catch(() => undefined)
      const raw = error instanceof Error ? error.message : String(error)
      if (/Please tell me who you are|user\.name|user\.email/i.test(raw)) {
        throw new Error(
          'Git user.name and user.email are not configured. Set them first, then try again.'
        )
      }
      throw new Error(`Could not initialize Git repository: ${raw}`)
    }
  }
  let gitRoot: string
  try {
    gitRoot = (
      await gitExecFileAsync(['rev-parse', '--show-toplevel'], {
        cwd: repo.path,
        hostGit: true
      })
    ).stdout.trim()
  } catch (error) {
    if (!existed) {
      await rm(gitDir, { recursive: true, force: true }).catch(() => undefined)
    }
    const raw = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not inspect initialized Git repository: ${raw}`)
  }
  if ((await realpath(gitRoot)) !== (await realpath(repo.path))) {
    if (!existed) {
      await rm(gitDir, { recursive: true, force: true }).catch(() => undefined)
    }
    throw new Error('Git initialized a repository at a parent folder instead of this folder.')
  }
  const rootSpellingMatches =
    normalizeRuntimePathForComparison(gitRoot) === normalizeRuntimePathForComparison(repo.path)
  return {
    kind: 'git',
    folderUpgradeGitRootPath: gitRoot,
    ...(rootSpellingMatches ? { externalWorktreeVisibility: 'hide' as const } : {})
  }
}
