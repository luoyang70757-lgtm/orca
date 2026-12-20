import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { GeneralSubPage } from './general-sub-pages'
import type { WorkspaceHealthIssue } from '../../../../../shared/workspace-health/workspace-health'
import { diagnoseWorkspaceHealth } from '../../../../../shared/workspace-health/workspace-health'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import type { SettingsHostScope } from '../host-scope/settings-host-scope'
import { GENERAL_SETTING_ANCHORS } from './general-setting-anchors'
import { getGeneralWorkspaceSettingKeywords } from './general-search'
import { useWorkspaceDirSetting } from './RemoteWorkspaceDirectorySetting'

type WorkspaceHealthPanelProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  hostScope: SettingsHostScope
  nestWorkspaces: boolean
  onSelectSubPage?: (page: GeneralSubPage, sectionId?: string) => void
}

export function WorkspaceHealthPanel({
  settings,
  updateSettings,
  hostScope,
  nestWorkspaces,
  onSelectSubPage
}: WorkspaceHealthPanelProps): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStoreKey('repos')
  const projects = useAppStoreKey('projects')
  const projectHostSetups = useAppStoreKey('projectHostSetups')
  const workspaceDirSetting = useWorkspaceDirSetting(hostScope, settings, updateSettings)
  const workspaceDir =
    workspaceDirSetting.setting.state === 'ready'
      ? workspaceDirSetting.setting.value
      : settings.workspaceDir
  const [repairingId, setRepairingId] = useState<string | null>(null)
  const [fixingDir, setFixingDir] = useState(false)

  const report = useMemo(
    () =>
      diagnoseWorkspaceHealth({
        repos,
        projects,
        projectHostSetups,
        workspaceDir: workspaceDir ?? '',
        nestWorkspaces
      }),
    [repos, projects, projectHostSetups, workspaceDir, nestWorkspaces]
  )

  const removeStaleMember = async (
    issue: Extract<WorkspaceHealthIssue, { code: 'stale-project-member' }>
  ) => {
    const project = projects.find((entry) => entry.id === issue.projectId)
    if (!project?.members) {
      return
    }
    const members = project.members.filter((member) => member.id !== issue.memberId)
    const hostId =
      projectHostSetups.find((setup) => setup.projectId === project.id)?.hostId ??
      LOCAL_EXECUTION_HOST_ID
    setRepairingId(issue.memberId)
    await appStoreActions.updateProject(project.id, { members }, hostId).then(
      () => setRepairingId(null),
      () => setRepairingId(null)
    )
  }

  const renderIssue = (issue: WorkspaceHealthIssue): React.JSX.Element => {
    switch (issue.code) {
      case 'worktree-dir-inside-repo':
        return (
          <li
            key={`${issue.code}:${issue.repoId}`}
            className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-border bg-card/60 px-3 py-2.5"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warning" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-foreground">
                {t(
                  'settings.workspaceHealth.worktreeDirTitle',
                  'Worktree directory overlaps a repository'
                )}
              </p>
              <p className="wrap-anywhere text-xs text-muted-foreground">
                {t(
                  'settings.workspaceHealth.worktreeDirDescription',
                  '{{repo}} would create worktrees inside {{path}}. Choose a workspace directory outside your repositories, or turn off Folder per project.',
                  { repo: issue.repoName, path: issue.worktreeRoot }
                )}
              </p>
              <p className="wrap-anywhere text-xs text-muted-foreground">
                {t(
                  'settings.workspaceHealth.worktreeDirFixHint',
                  'Recommended workspace directory: {{path}}',
                  { path: issue.recommendedWorkspaceDir }
                )}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="default"
                size="sm"
                className="h-7"
                disabled={fixingDir || workspaceDirSetting.readOnly}
                onClick={() => {
                  setFixingDir(true)
                  void workspaceDirSetting
                    .update(issue.recommendedWorkspaceDir)
                    .finally(() => setFixingDir(false))
                }}
              >
                {t('settings.workspaceHealth.fixAutomatically', 'Fix automatically')}
              </Button>
              {onSelectSubPage ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7"
                  onClick={() => onSelectSubPage('folder')}
                >
                  {t(
                    'settings.workspaceHealth.changeWorkspaceDir',
                    'Open workspace folder settings'
                  )}
                </Button>
              ) : null}
            </div>
          </li>
        )
      case 'stale-project-member':
        return (
          <li
            key={`${issue.code}:${issue.memberId}`}
            className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-border bg-card/60 px-3 py-2.5"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warning" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-foreground">
                {t(
                  'settings.workspaceHealth.staleMemberTitle',
                  'Project member is no longer registered'
                )}
              </p>
              <p className="wrap-anywhere text-xs text-muted-foreground">
                {t(
                  'settings.workspaceHealth.staleMemberDescription',
                  '{{member}} in {{project}} points to a repository that is not registered on this host.',
                  { member: issue.memberName, project: issue.projectName }
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 shrink-0"
              disabled={repairingId === issue.memberId}
              onClick={() => void removeStaleMember(issue)}
            >
              {t('settings.workspaceHealth.removeMember', 'Remove member')}
            </Button>
          </li>
        )
      case 'stale-host-setup':
        return (
          <li
            key={`${issue.code}:${issue.setupId}`}
            className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-border bg-card/60 px-3 py-2.5"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warning" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-foreground">
                {t('settings.workspaceHealth.staleSetupTitle', 'Host setup is stale')}
              </p>
              <p className="wrap-anywhere text-xs text-muted-foreground">
                {t(
                  'settings.workspaceHealth.staleSetupDescription',
                  '{{name}} is configured on {{host}}, but its repository is not registered on that host.',
                  { name: issue.displayName, host: issue.hostId }
                )}
              </p>
            </div>
          </li>
        )
    }
  }

  return (
    <SearchableSetting
      id={GENERAL_SETTING_ANCHORS.health}
      title={t('settings.workspaceHealth.title', 'Workspace health')}
      description={t(
        'settings.workspaceHealth.description',
        'Check worktree directories and project members for issues.'
      )}
      keywords={getGeneralWorkspaceSettingKeywords(GENERAL_SETTING_ANCHORS.health)}
      className="space-y-3 py-3"
    >
      <div className="space-y-2">
        {report.issues.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="size-4 shrink-0 text-status-success" />
            {t(
              'settings.workspaceHealth.allGood',
              'No issues found across {{repos}} repositories and {{projects}} projects.',
              { repos: report.checkedRepos, projects: report.checkedProjects }
            )}
          </p>
        ) : (
          <>
            <p className="flex items-center gap-2 text-xs text-status-warning">
              <AlertTriangle className="size-4 shrink-0" />
              {t('settings.workspaceHealth.needsAttention', 'Some checks need attention.')}
            </p>
            <ul className="space-y-2">{report.issues.map(renderIssue)}</ul>
          </>
        )}
      </div>
    </SearchableSetting>
  )
}
