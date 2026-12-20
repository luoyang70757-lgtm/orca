import type { Project } from '../project-types'

/** Drop member rows that point at a repo id no longer registered on any host. */
export function pruneProjectMembersForRemovedRepo(
  projects: readonly Project[],
  removedRepoId: string
): readonly Project[] {
  let changed = false
  const next = projects.map((project) => {
    if (!project.members?.some((member) => member.repoId === removedRepoId)) {
      return project
    }
    changed = true
    const members = project.members.filter((member) => member.repoId !== removedRepoId)
    if (members.length > 0) {
      return { ...project, members }
    }
    const withoutMembers = { ...project }
    delete withoutMembers.members
    return withoutMembers
  })
  return changed ? next : projects
}

/** Drop members linked to a repo id that is not present in the current catalog; disk-only members stay. */
export function pruneUnregisteredProjectMembers(
  projects: readonly Project[],
  currentRepoIds: ReadonlySet<string>
): readonly Project[] {
  let changed = false
  const next = projects.map((project) => {
    if (!project.members?.some((member) => member.repoId && !currentRepoIds.has(member.repoId))) {
      return project
    }
    changed = true
    const members = project.members.filter(
      (member) => !member.repoId || currentRepoIds.has(member.repoId)
    )
    if (members.length > 0) {
      return { ...project, members }
    }
    const withoutMembers = { ...project }
    delete withoutMembers.members
    return withoutMembers
  })
  return changed ? next : projects
}
