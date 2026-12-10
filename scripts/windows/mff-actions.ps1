param(
  [Parameter(Mandatory = $true)]
  [ValidateSet(
    'status',
    'status-line',
    'dev',
    'dev-restart',
    'studio',
    'stop-servers',
    'check',
    'build',
    'deploy',
    'deploy-full',
    'sync-thanosvibs',
    'sync-worldboss',
    'clean-next',
    'install',
    'open-dev',
    'open-studio',
    'open-prod'
  )]
  [string]$Action,
  [switch]$SpawnConsole,
  [switch]$PauseOnExit
)

$ErrorActionPreference = 'Stop'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
try {
  [Console]::InputEncoding = $utf8NoBom
  [Console]::OutputEncoding = $utf8NoBom
} catch {
  # Ignored in windowless GUI hosts
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $RepoRoot

$DevHost = if ($env:MFF_DEV_HOST) { $env:MFF_DEV_HOST } else { '127.0.0.1' }
$DevPort = if ($env:MFF_DEV_PORT) { [int]$env:MFF_DEV_PORT } else { 3700 }
$StudioHost = if ($env:MFF_STUDIO_HOST) { $env:MFF_STUDIO_HOST } else { '127.0.0.1' }
$StudioPort = if ($env:MFF_STUDIO_PORT) { [int]$env:MFF_STUDIO_PORT } else { 3710 }
$DevUrl = "http://${DevHost}:${DevPort}/"
$StudioUrl = "http://${StudioHost}:${StudioPort}/sync"
$ProdUrl = 'https://mff-data-hub.pages.dev/'

function Get-ListeningPids([int]$Port) {
  try {
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) { return @() }
    return @($conns | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 })
  } catch {
    return @()
  }
}

function Test-PortOpen([int]$Port) {
  return (Get-ListeningPids -Port $Port).Count -gt 0
}

function Stop-PortProcesses([int]$Port, [string]$Label) {
  $pids = Get-ListeningPids -Port $Port
  if ($pids.Count -eq 0) {
    return $false
  }
  foreach ($procId in $pids) {
    try {
      & taskkill /PID $procId /T /F 2>$null | Out-Null
    } catch {
      try { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue } catch {}
    }
  }
  Start-Sleep -Milliseconds 350
  Write-Host "[MFF] $Label (:$Port) 중지 완료" -ForegroundColor DarkGray
  return $true
}

function Open-Url([string]$Url) {
  Start-Process $Url
}

function Wait-AndOpenUrl([int]$Port, [string]$Url, [int]$TimeoutSeconds = 45) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-PortOpen -Port $Port) {
      Open-Url $Url
      return $true
    }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Start-ActionConsole([string]$TargetAction, [string]$Title, [bool]$ShouldPause = $true) {
  $scriptPath = $PSCommandPath
  $pauseFlag = if ($ShouldPause) { '-PauseOnExit' } else { '' }
  $cmd = "chcp 65001 >nul & title $Title & powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`" -Action $TargetAction $pauseFlag"
  Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', $cmd) -WorkingDirectory $RepoRoot
}

function Assert-Dependencies {
  if (-not (Test-Path (Join-Path $RepoRoot 'node_modules'))) {
    throw 'node_modules가 없습니다. 먼저 의존성 설치(npm install)를 실행해 주세요.'
  }
}

function Run-Npm([string[]]$Arguments) {
  & npm @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "npm $($Arguments -join ' ') 실패 (종료 코드: $LASTEXITCODE)"
  }
}

function Start-DevWindow {
  Assert-Dependencies
  $cmd = "chcp 65001 >nul & title MFF Data Hub - Dev Server (:$DevPort) & cd /d `"$RepoRoot`" & npm run dev -w @mff-data-hub/web -- --hostname $DevHost -p $DevPort"
  Start-Process -FilePath 'cmd.exe' -ArgumentList @('/k', $cmd) -WorkingDirectory $RepoRoot
}

function Start-StudioWindow {
  Assert-Dependencies
  $cmd = "chcp 65001 >nul & title MFF Data Hub - Sync Studio (:$StudioPort) & cd /d `"$RepoRoot`" & npm run studio -- --host $StudioHost --port $StudioPort --open"
  Start-Process -FilePath 'cmd.exe' -ArgumentList @('/k', $cmd) -WorkingDirectory $RepoRoot
}

if ($SpawnConsole) {
  $titles = @{
    'check'           = 'MFF Data Hub - 빠른 검증'
    'build'           = 'MFF Data Hub - 프로덕션 빌드'
    'deploy'          = 'MFF Data Hub - 빌드 및 Cloudflare 배포'
    'deploy-full'     = 'MFF Data Hub - 전체 검증 후 배포'
    'sync-thanosvibs' = 'MFF Data Hub - Thanosvibs 동기화'
    'sync-worldboss'  = 'MFF Data Hub - World Boss 동기화'
    'install'         = 'MFF Data Hub - 의존성 설치'
  }
  $title = if ($titles.ContainsKey($Action)) { $titles[$Action] } else { "MFF Data Hub - $Action" }
  Start-ActionConsole -TargetAction $Action -Title $title -ShouldPause $true
  exit 0
}

$exitCode = 0
try {
  switch ($Action) {
    'status' {
      $devOn = Test-PortOpen -Port $DevPort
      $studioOn = Test-PortOpen -Port $StudioPort
      $branch = ''
      $dirty = 0
      try {
        $branch = (& git rev-parse --abbrev-ref HEAD 2>$null | Out-String).Trim()
        $statusLines = @(& git status --porcelain 2>$null | Where-Object { $_ -and $_.Trim().Length -gt 0 })
        $dirty = $statusLines.Count
      } catch {}
      @{
        devRunning    = $devOn
        studioRunning = $studioOn
        devPort       = $DevPort
        studioPort    = $StudioPort
        branch        = $branch
        dirtyCount    = $dirty
      } | ConvertTo-Json -Compress
    }

    'status-line' {
      $devText = if (Test-PortOpen -Port $DevPort) { "ON (:$DevPort)" } else { 'OFF' }
      $studioText = if (Test-PortOpen -Port $StudioPort) { "ON (:$StudioPort)" } else { 'OFF' }
      $branch = ''
      $dirty = 0
      try {
        $branch = (& git rev-parse --abbrev-ref HEAD 2>$null | Out-String).Trim()
        $dirty = @(& git status --porcelain 2>$null | Where-Object { $_ -and $_.Trim().Length -gt 0 }).Count
      } catch {}
      Write-Output "Dev: $devText  /  Studio: $studioText  /  Git: $branch (${dirty}개 변경)"
    }

    'dev' {
      if (Test-PortOpen -Port $DevPort) {
        Write-Host "[MFF] 개발 서버(:$DevPort)가 이미 실행 중입니다. 브라우저를 엽니다." -ForegroundColor Green
        Open-Url $DevUrl
      } else {
        Write-Host "[MFF] 개발 서버(:$DevPort)를 시작합니다..." -ForegroundColor Cyan
        Start-DevWindow
        if (Wait-AndOpenUrl -Port $DevPort -Url $DevUrl -TimeoutSeconds 45) {
          Write-Host "[MFF] 개발 서버 준비 완료: $DevUrl" -ForegroundColor Green
        } else {
          Write-Host "[MFF] 서버 시작 중입니다. 준비되면 $DevUrl 로 접속해 주세요." -ForegroundColor Yellow
        }
      }
    }

    'dev-restart' {
      Stop-PortProcesses -Port $DevPort -Label '개발 서버' | Out-Null
      Write-Host "[MFF] 개발 서버(:$DevPort)를 다시 시작합니다..." -ForegroundColor Cyan
      Start-DevWindow
      if (Wait-AndOpenUrl -Port $DevPort -Url $DevUrl -TimeoutSeconds 45) {
        Write-Host "[MFF] 개발 서버 재시작 완료: $DevUrl" -ForegroundColor Green
      }
    }

    'studio' {
      if (Test-PortOpen -Port $StudioPort) {
        Write-Host "[MFF] Sync Studio(:$StudioPort)가 이미 실행 중입니다. 브라우저를 엽니다." -ForegroundColor Green
        Open-Url $StudioUrl
      } else {
        Write-Host "[MFF] Sync Studio(:$StudioPort)를 시작합니다..." -ForegroundColor Cyan
        Start-StudioWindow
      }
    }

    'stop-servers' {
      $stoppedDev = Stop-PortProcesses -Port $DevPort -Label '개발 서버'
      $stoppedStudio = Stop-PortProcesses -Port $StudioPort -Label 'Sync Studio'
      if (-not $stoppedDev -and -not $stoppedStudio) {
        Write-Host '[MFF] 실행 중인 로컬 서버가 없습니다.' -ForegroundColor DarkGray
      }
    }

    'check' {
      Assert-Dependencies
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [1/2] 타입체크 + 테스트 (check --fast)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'hub', '--', 'check', '--fast')
      Write-Host ''
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [2/2] ESLint 검사 (lint)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'lint')
      Write-Host ''
      Write-Host '[MFF] 모든 검증을 통과했습니다.' -ForegroundColor Green
    }

    'build' {
      Assert-Dependencies
      Stop-PortProcesses -Port $DevPort -Label '개발 서버 (.next 충돌 방지)' | Out-Null
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' 프로덕션 정적 빌드 (npm run build)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'build')
      Write-Host ''
      Write-Host '[MFF] 빌드 완료: apps\web\out' -ForegroundColor Green
    }

    'deploy' {
      Assert-Dependencies
      Stop-PortProcesses -Port $DevPort -Label '개발 서버 (.next 충돌 방지)' | Out-Null
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [1/2] 프로덕션 정적 빌드 (npm run build)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'build')
      Write-Host ''
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [2/2] Cloudflare Pages 프로덕션 배포' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      & npx --no-install wrangler pages deploy apps/web/out --project-name=mff-data-hub --branch=main --commit-dirty=true
      if ($LASTEXITCODE -ne 0) {
        throw "Cloudflare Pages 배포 실패 (종료 코드: $LASTEXITCODE)"
      }
      Write-Host ''
      Write-Host "[MFF] 배포 완료: $ProdUrl" -ForegroundColor Green
    }

    'deploy-full' {
      Assert-Dependencies
      Stop-PortProcesses -Port $DevPort -Label '개발 서버 (.next 충돌 방지)' | Out-Null
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [1/4] 빠른 전체 검증 (check --fast)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'hub', '--', 'check', '--fast')
      Write-Host ''
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [2/4] ESLint 검사 (lint)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'lint')
      Write-Host ''
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [3/4] 프로덕션 정적 빌드 (npm run build)' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Run-Npm @('run', 'build')
      Write-Host ''
      Write-Host '==================================================' -ForegroundColor DarkCyan
      Write-Host ' [4/4] Cloudflare Pages 프로덕션 배포' -ForegroundColor Cyan
      Write-Host '==================================================' -ForegroundColor DarkCyan
      & npx --no-install wrangler pages deploy apps/web/out --project-name=mff-data-hub --branch=main --commit-dirty=true
      if ($LASTEXITCODE -ne 0) {
        throw "Cloudflare Pages 배포 실패 (종료 코드: $LASTEXITCODE)"
      }
      Write-Host ''
      Write-Host "[MFF] 전체 검증 및 배포 완료: $ProdUrl" -ForegroundColor Green
    }

    'sync-thanosvibs' {
      Assert-Dependencies
      if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
        throw 'ffmpeg가 PATH에 없습니다. 새 이미지 동기화를 위해 ffmpeg를 설치해 주세요.'
      }
      Write-Host '[MFF] Thanosvibs 데이터 동기화를 시작합니다...' -ForegroundColor Cyan
      Run-Npm @('run', 'sync:thanosvibs')
      Write-Host '[MFF] Thanosvibs 동기화 완료.' -ForegroundColor Green
    }

    'sync-worldboss' {
      Assert-Dependencies
      Write-Host '[MFF] World Boss 데이터 동기화를 시작합니다...' -ForegroundColor Cyan
      Run-Npm @('run', 'sync:worldboss')
      Write-Host '[MFF] World Boss 동기화 완료.' -ForegroundColor Green
    }

    'clean-next' {
      Stop-PortProcesses -Port $DevPort -Label '개발 서버' | Out-Null
      $nextDir = Join-Path $RepoRoot 'apps\web\.next'
      if (Test-Path $nextDir) {
        Remove-Item -Recurse -Force $nextDir
        Write-Host '[MFF] apps\web\.next 캐시를 삭제했습니다.' -ForegroundColor Green
      } else {
        Write-Host '[MFF] 삭제할 .next 캐시가 없습니다.' -ForegroundColor DarkGray
      }
    }

    'install' {
      Write-Host '[MFF] npm install을 실행합니다...' -ForegroundColor Cyan
      Run-Npm @('install')
      Write-Host '[MFF] 의존성 설치 완료.' -ForegroundColor Green
    }

    'open-dev' { Open-Url $DevUrl }
    'open-studio' { Open-Url $StudioUrl }
    'open-prod' { Open-Url $ProdUrl }
  }
} catch {
  $exitCode = 1
  Write-Host ''
  Write-Host "[오류] $($_.Exception.Message)" -ForegroundColor Red
}

if ($PauseOnExit) {
  Write-Host ''
  Write-Host '아무 키나 누르면 창을 닫습니다...' -ForegroundColor DarkGray
  $null = $Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown')
}

exit $exitCode
