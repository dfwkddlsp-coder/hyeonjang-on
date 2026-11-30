' HyeonjangOn J-ONE sync: called by Task Scheduler, runs jone-sync.ps1 without a console window
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\jone-sync.ps1""", 0, False
