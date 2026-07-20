[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$taskName = "AgroClima Brasil IA AutoStart"
$startupDir = [Environment]::GetFolderPath("Startup")
$startupCmd = Join-Path $startupDir "nro-weather-ia-startup.cmd"

$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($null -ne $task) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  Write-Host "Autostart removido do Agendador: $taskName"
}

if (Test-Path $startupCmd) {
  Remove-Item -Path $startupCmd -Force
  Write-Host "Autostart removido da pasta Startup: $startupCmd"
}

if ($null -eq $task -and -not (Test-Path $startupCmd)) {
  Write-Host "Autostart nao encontrado."
}
