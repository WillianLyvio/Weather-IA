[CmdletBinding()]
param(
  [switch]$StopDatabase
)

$ErrorActionPreference = "Stop"

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptRoot "..\..")).Path
$runtimeDir = Join-Path $repoRoot ".runtime"
$apiPidFile = Join-Path $runtimeDir "api.pid"
$webPidFile = Join-Path $runtimeDir "web.pid"

function Find-ProcessByToken {
  param(
    [Parameter(Mandatory = $true)][string]$CommandToken
  )

  $candidate = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$CommandToken*" } |
    Select-Object -First 1

  if ($null -eq $candidate) {
    return $null
  }

  return Get-Process -Id $candidate.ProcessId -ErrorAction SilentlyContinue
}

function Stop-FromPidFile {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$PidFile,
    [Parameter(Mandatory = $true)][string]$CommandToken
  )

  if (-not (Test-Path $PidFile)) {
    $fallback = Find-ProcessByToken -CommandToken $CommandToken
    if ($null -eq $fallback) {
      Write-Host "$Name nao estava em execucao."
      return
    }

    Write-Host "Parando $Name (PID $($fallback.Id))..."
    Stop-Process -Id $fallback.Id -Force -ErrorAction SilentlyContinue
    return
  }

  $pidValue = (Get-Content -Path $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
  Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue

  if (-not $pidValue) {
    $fallback = Find-ProcessByToken -CommandToken $CommandToken
    if ($null -eq $fallback) {
      Write-Host "$Name nao estava em execucao."
      return
    }

    Write-Host "Parando $Name (PID $($fallback.Id))..."
    Stop-Process -Id $fallback.Id -Force -ErrorAction SilentlyContinue
    return
  }

  $processId = 0
  if (-not [int]::TryParse($pidValue, [ref]$processId)) {
    $fallback = Find-ProcessByToken -CommandToken $CommandToken
    if ($null -eq $fallback) {
      Write-Host "$Name nao estava em execucao."
      return
    }

    Write-Host "Parando $Name (PID $($fallback.Id))..."
    Stop-Process -Id $fallback.Id -Force -ErrorAction SilentlyContinue
    return
  }

  $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $processId" -ErrorAction SilentlyContinue
  if ($null -eq $proc -or $proc.CommandLine -notlike "*$CommandToken*") {
    $fallback = Find-ProcessByToken -CommandToken $CommandToken
    if ($null -eq $fallback) {
      Write-Host "$Name nao estava em execucao."
      return
    }

    Write-Host "Parando $Name (PID $($fallback.Id))..."
    Stop-Process -Id $fallback.Id -Force -ErrorAction SilentlyContinue
    return
  }

  Write-Host "Parando $Name (PID $processId)..."
  Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
}

Stop-FromPidFile -Name "API" -PidFile $apiPidFile -CommandToken "apps\api\dist\"
Stop-FromPidFile -Name "WEB" -PidFile $webPidFile -CommandToken "next\dist\bin\next"

if ($StopDatabase) {
  Push-Location $repoRoot
  try {
    Write-Host "Parando banco PostgreSQL..."
    docker compose stop postgres | Out-Host
  }
  finally {
    Pop-Location
  }
}

Write-Host "Finalizado."
