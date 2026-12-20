import React from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export const FolderGitInitPrompt = React.memo(function FolderGitInitPrompt({
  repoId,
  hostId
}: {
  repoId: string
  hostId?: ExecutionHostId | null
}): React.JSX.Element {
  const t = useTranslate()
  const [initializingGit, setInitializingGit] = React.useState(false)
  const [gitInitError, setGitInitError] = React.useState<string | null>(null)
  const handleInitializeGit = async (): Promise<void> => {
    setInitializingGit(true)
    setGitInitError(null)
    const ok = await appStoreActions.initializeRepoGit(repoId, hostId ? { hostId } : undefined)
    if (!ok) {
      setGitInitError(
        t(
          'newWorkspace.folderGitInit.failed',
          'Could not initialize Git repository. Check Git is installed and user.name/user.email are configured, then try again.'
        )
      )
    }
    setInitializingGit(false)
  }
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2.5">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-medium text-foreground">
          {t('newWorkspace.folderGitInit.title', 'Enable worktrees for this folder')}
        </p>
        <p className="text-xs text-muted-foreground">
          {t(
            'newWorkspace.folderGitInit.description',
            'Initialize a Git repository in this folder to create isolated worktrees. Existing files stay in place and an initial commit is created.'
          )}
        </p>
        {gitInitError ? (
          <p role="alert" className="text-xs text-destructive">
            {gitInitError}
          </p>
        ) : null}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="shrink-0"
        disabled={initializingGit}
        onClick={() => void handleInitializeGit()}
      >
        {initializingGit
          ? t('newWorkspace.folderGitInit.initializing', 'Initializing Git…')
          : t('newWorkspace.folderGitInit.button', 'Initialize Git repository')}
      </Button>
    </div>
  )
})
