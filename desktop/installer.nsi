; Queryfern Windows installer (NSIS)
; Built by scripts/package-windows.ps1 with /DVERSION, /DAPP_DIR, /DOUTFILE, /DICON.

Unicode true

!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!ifndef APP_DIR
  !error "APP_DIR is required"
!endif
!ifndef OUTFILE
  !define OUTFILE "Queryfern-Setup.exe"
!endif
!ifndef ICON
  !define ICON "desktop\icon.ico"
!endif

Name "Queryfern"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Queryfern"
InstallDirRegKey HKCU "Software\Queryfern" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!define MUI_ABORTWARNING
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*.*"

  CreateDirectory "$SMPROGRAMS\Queryfern"
  CreateShortcut "$SMPROGRAMS\Queryfern\Queryfern.lnk" "$INSTDIR\Queryfern.exe" "" "$INSTDIR\Queryfern.exe" 0
  CreateShortcut "$DESKTOP\Queryfern.lnk" "$INSTDIR\Queryfern.exe" "" "$INSTDIR\Queryfern.exe" 0

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\Queryfern" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "DisplayName" "Queryfern"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "Publisher" "Adam Piotrowski"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "DisplayIcon" "$INSTDIR\Queryfern.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "NoModify" "1"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern" "NoRepair" "1"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Queryfern.lnk"
  Delete "$SMPROGRAMS\Queryfern\Queryfern.lnk"
  RMDir "$SMPROGRAMS\Queryfern"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Queryfern"
  DeleteRegKey HKCU "Software\Queryfern"
SectionEnd
