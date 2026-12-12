; ================= نصاب برنامهٔ دیسیپلین =================
; با Inno Setup 6 ساخته می‌شود

#define MyAppName "Discipline"
#define MyAppNameFa "دیسیپلین"
; نسخه از CI پاس داده می‌شود: iscc installer.iss /DAPP_VERSION=1.0.<run_number>
#ifndef APP_VERSION
  #define APP_VERSION "1.0"
#endif
#define MyAppExeName "Discipline.exe"

[Setup]
AppId={{8C3B6F52-1D46-4A9A-9B42-7A31D51E001A}
AppName={#MyAppName}
AppVersion={#APP_VERSION}
AppVerName={#MyAppName} {#APP_VERSION}
AppPublisher=Discipline
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppNameFa}
UninstallDisplayIcon={app}\{#MyAppExeName}
OutputDir=dist
OutputBaseFilename=Discipline-Setup-{#APP_VERSION}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=assets\icon.ico
VersionInfoDescription=نصاب برنامهٔ دیسیپلین
ShowLanguageDialog=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional icons:"

[Files]
Source: "dist\Discipline.exe"; DestDir: "{app}"; Flags: ignoreversion
; بوت‌استرپر WebView2 فقط در صورت نبود ران‌تایم نصب می‌شود
Source: "webview2bootstrapper.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall

[Icons]
Name: "{group}\{#MyAppNameFa}"; Filename: "{app}\{#MyAppExeName}"
Name: "{group}\Uninstall {#MyAppNameFa}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppNameFa}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{tmp}\webview2bootstrapper.exe"; Parameters: "/install /quiet /norestart"; \
  StatusMsg: "Installing Microsoft Edge WebView2 runtime…"; \
  Check: not IsWebView2Installed; Flags: skipifdoesntexist
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppNameFa}"; \
  Flags: nowait postinstall skipifsilent runascurrentuser

[Code]
const
  WebView2Guid = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function IsWebView2Installed: Boolean;
var
  Ver: String;
begin
  Result :=
    RegQueryStringValue(HKEY_LOCAL_MACHINE, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\' + WebView2Guid, 'pv', Ver) or
    RegQueryStringValue(HKEY_LOCAL_MACHINE, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\' + WebView2Guid, 'pv', Ver) or
    RegQueryStringValue(HKEY_CURRENT_USER, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\' + WebView2Guid, 'pv', Ver);
end;
