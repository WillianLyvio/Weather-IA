[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptRoot "..\..")).Path
$startScript = Join-Path $repoRoot "scripts\windows\start-nro-weather.ps1"
$taskName = "AgroClima Brasil IA AutoStart"
$currentUser = "$env:USERDOMAIN\$env:USERNAME"
$startupDir = [Environment]::GetFolderPath("Startup")
$startupCmd = Join-Path $startupDir "nro-weather-ia-startup.cmd"

if (-not (Test-Path $startScript)) {
  throw "Script de inicializacao nao encontrado: $startScript"
}

$action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`" -SkipBuild"

$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited

try {
  Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Description "Inicia API e WEB do AgroClima Brasil IA automaticamente no logon." `
    -Force | Out-Null

  Write-Host "Autostart configurado com sucesso via Agendador: $taskName"
} catch {
  $startupContent = "@echo off`r`npowershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$startScript`" -SkipBuild`r`n"
  Set-Content -Path $startupCmd -Value $startupContent -Encoding ASCII
  Write-Host "Sem permissao no Agendador. Fallback criado na pasta Startup:"
  Write-Host $startupCmd
}
