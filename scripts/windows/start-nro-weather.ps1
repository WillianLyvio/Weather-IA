[CmdletBinding()]
param(
  [switch]$SkipBuild,
  [switch]$ForceRestart
)

$ErrorActionPreference = "Stop"

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptRoot "..\..")).Path
$runtimeDir = Join-Path $repoRoot ".runtime"
$logsDir = Join-Path $runtimeDir "logs"
$apiPidFile = Join-Path $runtimeDir "api.pid"
$webPidFile = Join-Path $runtimeDir "web.pid"
$apiLogOut = Join-Path $logsDir "api.out.log"
$apiLogErr = Join-Path $logsDir "api.err.log"
$webLogOut = Join-Path $logsDir "web.out.log"
$webLogErr = Join-Path $logsDir "web.err.log"

$apiEntry = $null
$apiEntryCandidates = @(
  (Join-Path $repoRoot "apps\api\dist\index.js"),
  (Join-Path $repoRoot "apps\api\dist\apps\api\src\index.js")
)
$webBuildId = Join-Path $repoRoot "apps\web\.next\BUILD_ID"
$nextBin = Join-Path $repoRoot "node_modules\next\dist\bin\next"
$apiCommandToken = "apps\api\dist\"

New-Item -ItemType Directory -Path $logsDir -Force | Out-Null

function Find-ManagedProcessByToken {
  param(
    [Parameter(Mandatory = $true)][string]$CommandToken
  )

  $candidates = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$CommandToken*" } |
    Select-Object -First 1

  if ($null -eq $candidates) {
    return $null
  }

  return Get-Process -Id $candidates.ProcessId -ErrorAction SilentlyContinue
}

function Test-ManagedProcess {
  param(
    [Parameter(Mandatory = $true)][string]$PidFile,
    [Parameter(Mandatory = $true)][string]$CommandToken
  )

  if (-not (Test-Path $PidFile)) {
    $discovered = Find-ManagedProcessByToken -CommandToken $CommandToken
    if ($null -ne $discovered) {
      Set-Content -Path $PidFile -Value $discovered.Id -NoNewline
    }
    return $discovered
  }

  $pidValue = (Get-Content -Path $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
  if (-not $pidValue) {
    Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
    $discovered = Find-ManagedProcessByToken -CommandToken $CommandToken
    if ($null -ne $discovered) {
      Set-Content -Path $PidFile -Value $discovered.Id -NoNewline
    }
    return $discovered
  }

  $processId = 0
  if (-not [int]::TryParse($pidValue, [ref]$processId)) {
    Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
    $discovered = Find-ManagedProcessByToken -CommandToken $CommandToken
    if ($null -ne $discovered) {
      Set-Content -Path $PidFile -Value $discovered.Id -NoNewline
    }
    return $discovered
  }

  $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $processId" -ErrorAction SilentlyContinue
  if ($null -eq $proc -or $proc.CommandLine -notlike "*$CommandToken*") {
    Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
    $discovered = Find-ManagedProcessByToken -CommandToken $CommandToken
    if ($null -ne $discovered) {
      Set-Content -Path $PidFile -Value $discovered.Id -NoNewline
    }
    return $discovered
  }

  return Get-Process -Id $processId -ErrorAction SilentlyContinue
}

function Stop-ManagedProcess {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$PidFile,
    [Parameter(Mandatory = $true)][string]$CommandToken
  )

  $running = Test-ManagedProcess -PidFile $PidFile -CommandToken $CommandToken
  if ($null -eq $running) {
    Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
    return
  }

  Write-Host "Parando $Name (PID $($running.Id))..."
  Stop-Process -Id $running.Id -Force -ErrorAction SilentlyContinue
  Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
}

function Start-ManagedProcess {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$PidFile,
    [Parameter(Mandatory = $true)][string]$CommandToken,
    [Parameter(Mandatory = $true)][string]$FilePath,
    [Parameter(Mandatory = $true)][string[]]$ArgumentList,
    [Parameter(Mandatory = $true)][string]$WorkingDirectory,
    [Parameter(Mandatory = $true)][string]$StdOutLog,
    [Parameter(Mandatory = $true)][string]$StdErrLog
  )

  $running = Test-ManagedProcess -PidFile $PidFile -CommandToken $CommandToken
  if ($null -ne $running -and -not $ForceRestart) {
    Write-Host "$Name ja esta em execucao (PID $($running.Id))."
    return
  }

  if ($null -ne $running -and $ForceRestart) {
    Stop-ManagedProcess -Name $Name -PidFile $PidFile -CommandToken $CommandToken
  }

  $quotedArgs = $ArgumentList | ForEach-Object {
    if ($_ -match '\s') {
      '"' + $_.Replace('"', '\"') + '"'
    } else {
      $_
    }
  }

  Write-Host "Iniciando $Name..."
  $proc = Start-Process -FilePath $FilePath `
    -ArgumentList $quotedArgs `
    -WorkingDirectory $WorkingDirectory `
    -WindowStyle Hidden `
    -RedirectStandardOutput $StdOutLog `
    -RedirectStandardError $StdErrLog `
    -PassThru

  Set-Content -Path $PidFile -Value $proc.Id -NoNewline
  Write-Host "$Name iniciado com PID $($proc.Id)."
}

function Ensure-DockerReady {
  $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
  if ($null -eq $dockerCmd) {
    throw "Docker nao encontrado no PATH."
  }

  docker info *> $null
  if ($LASTEXITCODE -eq 0) {
    return
  }

  $dockerDesktopPath = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  if (Test-Path $dockerDesktopPath) {
    Start-Process -FilePath $dockerDesktopPath -WindowStyle Hidden
  }

  for ($attempt = 1; $attempt -le 90; $attempt += 1) {
    Start-Sleep -Seconds 2
    docker info *> $null
    if ($LASTEXITCODE -eq 0) {
      return
    }
  }

  throw "Docker daemon nao ficou disponivel a tempo."
}

Push-Location $repoRoot
try {
  Ensure-DockerReady

  Write-Host "Subindo banco PostgreSQL..."
  docker compose up -d | Out-Host
  if ($LASTEXITCODE -ne 0) {
    throw "Falha ao subir o banco com docker compose."
  }

  if (-not $SkipBuild) {
    if (-not (Test-Path $webBuildId)) {
      Write-Host "Build de producao nao encontrado. Executando build..."
      npm.cmd run build
      if ($LASTEXITCODE -ne 0) {
        throw "Falha no build de producao."
      }
    }
  }

  foreach ($candidate in $apiEntryCandidates) {
    if (Test-Path $candidate) {
      $apiEntry = $candidate
      break
    }
  }

  if ($null -eq $apiEntry -or -not (Test-Path $apiEntry)) {
    throw "Arquivo da API nao encontrado em apps/api/dist. Execute npm run build."
  }

  if (-not (Test-Path $nextBin)) {
    throw "Binario do Next.js nao encontrado: $nextBin. Execute npm install."
  }

  if (-not (Test-Path $webBuildId)) {
    throw "Build do frontend nao encontrado em apps/web/.next. Execute npm run build."
  }

  $nodeExe = (Get-Command node -ErrorAction Stop).Source

  Start-ManagedProcess `
    -Name "API" `
    -PidFile $apiPidFile `
    -CommandToken $apiCommandToken `
    -FilePath $nodeExe `
    -ArgumentList @($apiEntry) `
    -WorkingDirectory (Join-Path $repoRoot "apps\\api") `
    -StdOutLog $apiLogOut `
    -StdErrLog $apiLogErr

  Start-ManagedProcess `
    -Name "WEB" `
    -PidFile $webPidFile `
    -CommandToken "next\dist\bin\next" `
    -FilePath $nodeExe `
    -ArgumentList @($nextBin, "start", "-p", "3000") `
    -WorkingDirectory (Join-Path $repoRoot "apps\\web") `
    -StdOutLog $webLogOut `
    -StdErrLog $webLogErr

  Write-Host "Aplicacao em producao iniciada. Web: http://localhost:3000 | API: http://localhost:4000"
  Write-Host "Logs em: $logsDir"
}
finally {
  Pop-Location
}
