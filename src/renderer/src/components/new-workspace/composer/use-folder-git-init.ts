import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { appStoreActions } from '@/store/actions'
import { useTranslate } from '@/i18n/use-translate'

export function useFolderGitInit({
  repoId,
  hostId,
  showPrompt,
  onCreate
}: {
  repoId?: string
  hostId?: ExecutionHostId | null
  showPrompt: boolean
  onCreate: () => void
}): {
  initializeFolderGit: () => Promise<boolean>
  handleFooterCreate: () => Promise<void>
} {
  const t = useTranslate()
  const onCreateRef = useRef(onCreate)
  useEffect(() => {
    onCreateRef.current = onCreate
  })
  const initializeFolderGit = async (): Promise<boolean> => {
    if (!repoId) {
      return false
    }
    return appStoreActions.initializeRepoGit(repoId, hostId ? { hostId } : undefined)
  }
  const handleFooterCreate = async (): Promise<void> => {
    if (!showPrompt) {
      onCreateRef.current()
      return
    }
    const ok = await initializeFolderGit()
    if (!ok) {
      toast.error(
        t(
          'newWorkspace.folderGitInit.failed',
          'Could not initialize Git repository. Check Git is installed and user.name/user.email are configured, then try again.'
        )
      )
      return
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 150))
    onCreateRef.current()
  }
  return { initializeFolderGit, handleFooterCreate }
}
