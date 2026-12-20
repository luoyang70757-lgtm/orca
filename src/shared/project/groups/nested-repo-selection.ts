/** Large folders must be opted into explicitly instead of absorbing every nested repository. */
export const NESTED_REPO_AUTO_SELECT_LIMIT = 5

export function getDefaultNestedRepoSelection(scan: {
  repos: readonly { path: string }[]
}): Set<string> {
  if (scan.repos.length > NESTED_REPO_AUTO_SELECT_LIMIT) {
    return new Set()
  }
  return new Set(scan.repos.map((repo) => repo.path))
}
