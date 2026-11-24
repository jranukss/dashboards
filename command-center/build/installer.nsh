; T20.03 (ADR-020): the background helper outlives the app and keeps its files open, so the installer and the uninstaller stop it before
; they touch any file. electron-builder's own check for the running app stays on as the fallback. Nothing here removes data.
!macro customInit
  IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 +2
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --stop-helper'
!macroend

!macro customUnInit
  IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 +2
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --stop-helper'
!macroend
