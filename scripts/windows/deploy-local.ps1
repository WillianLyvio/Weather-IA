[CmdletBinding()]
param(
  [switch]$SkipInstall,
  [switch]$RunSeed
)

$ErrorActionPreference = "Stop"

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptRoot "..\..")).Path
$startScript = Join-Path $repoRoot "scripts\windows\start-nro-weather.ps1"

function Invoke-Step {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][scriptblock]$Action
  )

  Write-Host ""
  Write-Host "==> $Name"
  & $Action
}

function Wait-HttpReady {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Url,
    [int]$MaxAttempts = 30,
    [int]$DelaySeconds = 2
  )

  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt += 1) {
    try {
      $statusCodeRaw = & curl.exe -s -o NUL -w "%{http_code}" $Url
      $statusCode = 0
      if ([int]::TryParse($statusCodeRaw, [ref]$statusCode) -and $statusCode -ge 200 -and $statusCode -lt 400) {
        Write-Host "$Name pronto em $Url (HTTP $statusCode)."
        return
      }
    } catch {
      if ($attempt -eq $MaxAttempts) {
        throw "$Name nao respondeu no tempo esperado ($Url)."
      }
    }

    Start-Sleep -Seconds $DelaySeconds
  }
}

Push-Location $repoRoot
try {
  if (-not $SkipInstall) {
    Invoke-Step -Name "Instalando dependencias" -Action {
      npm.cmd install
      if ($LASTEXITCODE -ne 0) {
        throw "Falha ao instalar dependencias."
      }
    }
  }

  Invoke-Step -Name "Subindo banco PostgreSQL" -Action {
    docker compose up -d
    if ($LASTEXITCODE -ne 0) {
      throw "Falha ao subir o banco."
    }
  }

  Invoke-Step -Name "Build de producao (API + WEB)" -Action {
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
      throw "Falha no build."
    }
  }

  Invoke-Step -Name "Aplicando migracoes" -Action {
    npm.cmd --workspace @nro-weather/api run db:migrate
    if ($LASTEXITCODE -ne 0) {
      throw "Falha na migracao do banco."
    }
  }

  if ($RunSeed) {
    Invoke-Step -Name "Executando seed (opcional)" -Action {
      npm.cmd --workspace @nro-weather/api run db:seed
      if ($LASTEXITCODE -ne 0) {
        throw "Falha no seed."
      }
    }
  }

  Invoke-Step -Name "Inicializando servicos em background" -Action {
    & $startScript -SkipBuild -ForceRestart
  }

  Invoke-Step -Name "Validando aplicacao" -Action {
    Wait-HttpReady -Name "API" -Url "http://localhost:4000/health"
    Wait-HttpReady -Name "WEB" -Url "http://localhost:3000"
  }

  Write-Host ""
  Write-Host "Deploy local concluido com sucesso."
  Write-Host "Web: http://localhost:3000"
  Write-Host "API: http://localhost:4000"
}
finally {
  Pop-Location
}
