import type { WorktreePathSettings } from './worktree-path-settings'
import { getRuntimePathOps, isWorkspaceDirRelativeToRepo } from './worktree-logic'
import { recommendSafeWorkspaceDir } from '../../../../shared/worktree/paths/workspace-dir-recommendation'

/** Reject an absolute workspaceDir layout that would nest a worktree inside the repository checkout. */
export function assertWorktreePathOutsideRepo(
  worktreePath: string,
  repoPath: string,
  settings: Pick<WorktreePathSettings, 'workspaceDir'>
): void {
  if (isWorkspaceDirRelativeToRepo(repoPath, settings.workspaceDir)) {
    return
  }
  const pathOps = getRuntimePathOps(repoPath, worktreePath)
  const relativePath = pathOps.relative(pathOps.resolve(repoPath), pathOps.resolve(worktreePath))
  const insideRepo =
    relativePath === '' ||
    (relativePath !== '..' &&
      !relativePath.startsWith(`..${pathOps.sep}`) &&
      !pathOps.isAbsolute(relativePath))
  if (insideRepo) {
    const recommended = recommendSafeWorkspaceDir(settings.workspaceDir, [repoPath])
    throw new Error(
      `Worktree path "${worktreePath}" is inside repository "${repoPath}". Choose a worktree directory outside your repositories.${
        recommended ? ` Recommended: ${recommended}` : ''
      }`
    )
  }
}
