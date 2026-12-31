; Ponmudi setup: installs for the current user only, so no administrator password is needed.
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!include MUI2.nsh
!include FileFunc.nsh
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ponmudi"
Name "Ponmudi"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Ponmudi"
InstallDirRegKey HKCU "Software\Ponmudi" "Dir"
RequestExecutionLevel user
ManifestDPIAware true
BrandingText "Ponmudi ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Ponmudi"
VIAddVersionKey "FileDescription" "Ponmudi Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Parthip Binu"
VIAddVersionKey "LegalCopyright" "Parthip Binu"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDE}"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${SIDE}"
!define MUI_WELCOMEPAGE_TITLE "Ponmudi: 22 Hairpins"
!define MUI_WELCOMEPAGE_TEXT "Drive a bus, a bike or a 4x4 up the hill road to Ponmudi.$\r$\n$\r$\nThis takes about 400 MB and one minute. The game needs no internet once it is installed.$\r$\n$\r$\nPress Next to go on."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Ponmudi.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Play now"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro CLOSED un
Function ${un}WaitClosed
  again:
  IfFileExists "$INSTDIR\Ponmudi.exe" 0 free
  ClearErrors
  FileOpen $0 "$INSTDIR\Ponmudi.exe" a
  IfErrors 0 shut
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Ponmudi is still open. Close the game, then press Retry." /SD IDCANCEL IDRETRY again
  Abort
  shut:
  FileClose $0
  free:
FunctionEnd
!macroend
!insertmacro CLOSED ""
!insertmacro CLOSED "un."

Section "Ponmudi"
  Call WaitClosed
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "${APP}/*.*"
  WriteUninstaller "$INSTDIR\Uninstall Ponmudi.exe"
  CreateShortcut "$DESKTOP\Ponmudi.lnk" "$INSTDIR\Ponmudi.exe"
  CreateShortcut "$SMPROGRAMS\Ponmudi.lnk" "$INSTDIR\Ponmudi.exe"
  WriteRegStr HKCU "Software\Ponmudi" "Dir" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Ponmudi"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Parthip Binu"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Ponmudi.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall Ponmudi.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall Ponmudi.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Call un.WaitClosed
  ; only files this setup put there, so nothing else in the folder is ever touched
  !include "${REMOVE}"
  Delete "$INSTDIR\Uninstall Ponmudi.exe"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\Ponmudi.lnk"
  Delete "$SMPROGRAMS\Ponmudi.lnk"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\Ponmudi"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your best times, wildlife log and settings?" /SD IDNO IDNO keep
  RMDir /r "$APPDATA\Ponmudi"
  keep:
SectionEnd
