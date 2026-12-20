import { describe, expect, it } from 'vitest'
import { pruneProjectMembersForRemovedRepo } from './project-member-cleanup'

describe('pruneProjectMembersForRemovedRepo', () => {
  it('drops only members referencing the removed repo and keeps other projects intact', () => {
    const projects = [
      {
        id: 'p1',
        displayName: 'one',
        badgeColor: '#000',
        sourceRepoIds: ['a'],
        createdAt: 1,
        updatedAt: 1,
        members: [
          { id: 'ma', displayName: 'a', kind: 'git' as const, repoId: 'a' },
          { id: 'mb', displayName: 'b', kind: 'git' as const, repoId: 'b' }
        ]
      },
      {
        id: 'p2',
        displayName: 'two',
        badgeColor: '#000',
        sourceRepoIds: ['a'],
        createdAt: 1,
        updatedAt: 1,
        members: [{ id: 'ma', displayName: 'a', kind: 'git' as const, repoId: 'a' }]
      }
    ]
    const next = pruneProjectMembersForRemovedRepo(projects, 'a')
    expect(next[0]?.members?.map((member) => member.repoId)).toEqual(['b'])
    expect(next[1]?.members).toBeUndefined()
  })
})
