import { describe, expect, it } from 'vitest'
import { recommendSafeWorkspaceDir } from './workspace-dir-recommendation'

describe('recommendSafeWorkspaceDir', () => {
  it('recommends a sibling directory outside both parent and containing repo layouts', () => {
    expect(recommendSafeWorkspaceDir('/Users/me/orca', ['/Users/me/orca/app'])).toBe(
      '/Users/me/orca-workspaces'
    )
    expect(recommendSafeWorkspaceDir('/Users/me/orca/app/.worktrees', ['/Users/me/orca/app'])).toBe(
      '/Users/me/orca/app-workspaces'
    )
    expect(recommendSafeWorkspaceDir('   ', ['/Users/me/orca/app'])).toBeNull()
  })
})
