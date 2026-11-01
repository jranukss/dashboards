/** Why a folder can't be used, in the words Juan reads (R-OS-11). One place for the dialog's checks and the CLAUDE.md warning toast. */
export type FolderReason = 'missing' | 'not-folder' | 'cant-enter' | 'not-absolute'

export const FOLDER_REASON_TEXT: Record<FolderReason, string> = {
  missing: "That folder isn't on this machine",
  'not-folder': "That isn't a folder",
  'cant-enter': "Can't open that folder",
  'not-absolute': "Type the folder's full path.",
}

export const isFolderReason = (value: unknown): value is FolderReason => typeof value === 'string' && Object.hasOwn(FOLDER_REASON_TEXT, value)
