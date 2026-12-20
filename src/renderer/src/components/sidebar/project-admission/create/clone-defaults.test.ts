import { describe, expect, it } from 'vitest'
import { getDefaultCloneParent } from './clone-defaults'

describe('getDefaultCloneParent', () => {
  it('keeps the default clone destination outside the worktree root', () => {
    expect(getDefaultCloneParent('/Users/me/Desktop/orca')).toBe('/Users/me/Desktop')
    expect(getDefaultCloneParent('/Users/me/Desktop/orca/workspaces/')).toBe(
      '/Users/me/Desktop/orca'
    )
    expect(getDefaultCloneParent('C:\\Users\\me\\orca')).toBe('C:\\Users\\me')
  })
})
