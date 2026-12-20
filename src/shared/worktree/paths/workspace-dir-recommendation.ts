import { isPathInsideOrEqual } from '../../file-access/cross-platform-path'

function trimTrailingSlash(value: string): string {
  return value.length > 1 ? value.replace(/[\\/]+$/, '') : value
}

/** Suggest a sibling directory that will not nest worktrees inside registered repositories. */
export function recommendSafeWorkspaceDir(
  workspaceDir: string,
  repoPaths: readonly string[]
): string | null {
  const trimmed = trimTrailingSlash(workspaceDir.trim())
  if (!trimmed) {
    return null
  }
  const containingRepo = repoPaths
    .map((repoPath) => trimTrailingSlash(repoPath.trim()))
    .filter((repoPath) => repoPath && isPathInsideOrEqual(repoPath, trimmed))
    .sort((left, right) => right.length - left.length)[0]
  const base = containingRepo ?? trimmed
  return `${base}-workspaces`
}
