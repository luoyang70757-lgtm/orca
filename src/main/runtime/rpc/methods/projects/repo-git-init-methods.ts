import { notShared, defineMethod } from '../../core'
import { RepoWithHost } from '../../../../../shared/rpc-contract/github/github-repo-target-params'
import { hostQualifiedRepoSelector } from '../../../workspaces/catalog/runtime-repo-selector'
import { projectRepoVisibilityForClient } from '../../workspace-client-views/repo-visibility-projection'
import { RepoReorder } from '../../../../../shared/rpc-contract/projects/repo-params'

export const REPO_GIT_INIT_METHODS = [
  defineMethod({
    name: 'repo.initGit',
    ...notShared('workspace'),
    params: RepoWithHost,
    handler: async (params, context) => ({
      repo: projectRepoVisibilityForClient(
        await context.runtime.initializeRepoGit(
          hostQualifiedRepoSelector(params.repo, params.repoHostId)
        ),
        context
      )
    })
  }),
  defineMethod({
    name: 'repo.reorder',
    ...notShared('workspace'),
    params: RepoReorder,
    handler: async (params, { runtime }) => runtime.reorderRepos(params.orderedIds)
  })
]
