import { describe, expect, it } from 'vitest'
import {
  getDefaultNestedRepoSelection,
  NESTED_REPO_AUTO_SELECT_LIMIT
} from './nested-repo-selection'

function scan(count: number): { repos: { path: string }[] } {
  return {
    repos: Array.from({ length: count }, (_, index) => ({ path: `/projects/repo-${index}` }))
  }
}

describe('getDefaultNestedRepoSelection', () => {
  it('preselects small scans but leaves large folders unchecked for explicit selection', () => {
    expect([...getDefaultNestedRepoSelection(scan(NESTED_REPO_AUTO_SELECT_LIMIT))]).toHaveLength(
      NESTED_REPO_AUTO_SELECT_LIMIT
    )
    expect([...getDefaultNestedRepoSelection(scan(NESTED_REPO_AUTO_SELECT_LIMIT + 1))]).toEqual([])
  })
})
