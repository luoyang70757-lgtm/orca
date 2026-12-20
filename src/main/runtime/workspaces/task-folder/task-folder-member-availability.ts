import fs from 'node:fs/promises'
import type { ResolvedWorktreeMember } from './project-worktree-companion-members'

/** Returns true and records a warning when a companion's source directory is missing on this host. */
export async function skipUnavailableCompanion(
  companion: ResolvedWorktreeMember,
  warnings: string[]
): Promise<boolean> {
  const available = await fs
    .stat(companion.sourcePath)
    .then((stat) => stat.isDirectory())
    .catch(() => false)
  if (available) {
    return false
  }
  warnings.push(`Skipped unavailable project member: ${companion.displayName}.`)
  return true
}
