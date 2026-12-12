# LearnZy V2 Local Dev Launcher (Windows PowerShell 5.1 compatible — zero Docker required)
# Launches all 5 services: identity (:8081), learning (:8082), tutor (:8083), gateway (:8080), frontend (:3000)
$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $RootDir '.env'
$BackendDir = Join-Path $RootDir 'backend'
$FrontendDir = Join-Path $RootDir 'frontend'

# Load .env into current process environment so child windows inherit all variables
if (Test-Path $EnvFile) {
    Write-Host "[LearnZy V2] Loading environment from .env" -ForegroundColor Cyan
    Get-Content $EnvFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith('#')) {
            $idx = $line.IndexOf('=')
            if ($idx -gt 0) {
                $key = $line.Substring(0, $idx).Trim()
                $val = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
                if ($val -ne '') {
                    [System.Environment]::SetEnvironmentVariable($key, $val, 'Process')
                }
            }
        }
    }
} else {
    Write-Host "[LearnZy V2] No .env found — running with zero-setup Local defaults (H2 + In-Memory Redis + Local Disk + Socratic Fallback)." -ForegroundColor Yellow
}

# Resolve effective ports
$GatewayPort = if ($env:GATEWAY_PORT) { [int]$env:GATEWAY_PORT } else { 8080 }
$IdentityPort = if ($env:IDENTITY_PORT) { [int]$env:IDENTITY_PORT } else { 8081 }
$LearningPort = if ($env:LEARNING_PORT) { [int]$env:LEARNING_PORT } else { 8082 }
$TutorPort = if ($env:TUTOR_PORT) { [int]$env:TUTOR_PORT } else { 8083 }
$FrontendPort = 3000

# Ensure routing URLs match configured ports when not explicitly overridden
if (-not $env:IDENTITY_SERVICE_URL) {
    $env:IDENTITY_SERVICE_URL = "http://localhost:$IdentityPort"
}
if (-not $env:LEARNING_SERVICE_URL) {
    $env:LEARNING_SERVICE_URL = "http://localhost:$LearningPort"
}
if (-not $env:TUTOR_SERVICE_URL) {
    $env:TUTOR_SERVICE_URL = "http://localhost:$TutorPort"
}
if (-not $env:NEXT_PUBLIC_API_URL) {
    $env:NEXT_PUBLIC_API_URL = "http://localhost:$GatewayPort/api"
}

# Check whether GATEWAY_PORT (default 8080) is already listening
$GatewayConflict = Get-NetTCPConnection -LocalPort $GatewayPort -State Listen -ErrorAction SilentlyContinue
if ($GatewayConflict) {
    $OwnerPid = ($GatewayConflict | Select-Object -First 1).OwningProcess
    $OwnerProc = Get-Process -Id $OwnerPid -ErrorAction SilentlyContinue
    $OwnerName = if ($OwnerProc) { "$($OwnerProc.ProcessName) (PID $OwnerPid)" } else { "PID $OwnerPid" }

    Write-Host ""
    Write-Host "[WARNING] Port $GatewayPort is already in use by $OwnerName!" -ForegroundColor Yellow
    Write-Host "          api-gateway may fail to bind on port $GatewayPort." -ForegroundColor Yellow
    Write-Host "          Tip: Create or update .env in learnzy-v2\ with:" -ForegroundColor Cyan
    Write-Host "               GATEWAY_PORT=18080" -ForegroundColor White
    Write-Host "               NEXT_PUBLIC_API_URL=http://localhost:18080/api" -ForegroundColor White
    Write-Host ""
}

# Warn if any downstream backend port is already listening
foreach ($svcPort in @(
    @{ Name = 'identity-school-service'; Port = $IdentityPort; EnvKey = 'IDENTITY_PORT' },
    @{ Name = 'learning-service'; Port = $LearningPort; EnvKey = 'LEARNING_PORT' },
    @{ Name = 'tutor-service'; Port = $TutorPort; EnvKey = 'TUTOR_PORT' }
)) {
    $conflict = Get-NetTCPConnection -LocalPort $svcPort.Port -State Listen -ErrorAction SilentlyContinue
    if ($conflict) {
        $pidVal = ($conflict | Select-Object -First 1).OwningProcess
        Write-Host "[WARNING] Port $($svcPort.Port) ($($svcPort.Name)) is already listening (PID $pidVal). Override $($svcPort.EnvKey) in .env if needed." -ForegroundColor Yellow
    }
}

Write-Host "[1/5] Starting identity-school-service (:$IdentityPort)..." -ForegroundColor Green
Start-Process powershell -WorkingDirectory $BackendDir -ArgumentList @(
    '-NoExit',
    '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'LearnZy V2 - identity-school-service (:$IdentityPort)'; .\gradlew.bat :identity-school-service:bootRun --console=plain"
)

Write-Host "[2/5] Starting learning-service (:$LearningPort)..." -ForegroundColor Green
Start-Process powershell -WorkingDirectory $BackendDir -ArgumentList @(
    '-NoExit',
    '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'LearnZy V2 - learning-service (:$LearningPort)'; .\gradlew.bat :learning-service:bootRun --console=plain"
)

Write-Host "[3/5] Starting tutor-service (:$TutorPort)..." -ForegroundColor Green
Start-Process powershell -WorkingDirectory $BackendDir -ArgumentList @(
    '-NoExit',
    '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'LearnZy V2 - tutor-service (:$TutorPort)'; .\gradlew.bat :tutor-service:bootRun --console=plain"
)

Write-Host "[4/5] Starting api-gateway (:$GatewayPort)..." -ForegroundColor Green
Start-Process powershell -WorkingDirectory $BackendDir -ArgumentList @(
    '-NoExit',
    '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'LearnZy V2 - api-gateway (:$GatewayPort)'; .\gradlew.bat :api-gateway:bootRun --console=plain"
)

if (Test-Path (Join-Path $FrontendDir 'package.json')) {
    Write-Host "[5/5] Starting Next.js frontend (:$FrontendPort)..." -ForegroundColor Green
    Start-Process powershell -WorkingDirectory $FrontendDir -ArgumentList @(
        '-NoExit',
        '-Command',
        "`$Host.UI.RawUI.WindowTitle = 'LearnZy V2 - frontend (:$FrontendPort)'; if (-not (Test-Path node_modules)) { npm install }; npm run dev"
    )
} else {
    Write-Host "[5/5] Frontend package.json not found — skipped." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "LearnZy V2 services launched in separate PowerShell windows:" -ForegroundColor Cyan
Write-Host "  - Frontend:                http://localhost:$FrontendPort"
Write-Host "  - API Gateway Health:      http://localhost:$GatewayPort/api/health"
Write-Host "  - All Services Health:     http://localhost:$GatewayPort/api/health/services"
Write-Host "  - Identity School Service: http://localhost:$IdentityPort/actuator/health"
Write-Host "  - Learning Service:        http://localhost:$LearningPort/actuator/health"
Write-Host "  - Tutor Service:           http://localhost:$TutorPort/actuator/health"
Write-Host "  - Default System Admin:    sysadmin@learnzy.local / Admin@1234"
Write-Host "Close the individual service windows to stop them."
