@echo off
setlocal
cd /d "%~dp0"

if "%MFF_STUDIO_HOST%"=="" set "MFF_STUDIO_HOST=127.0.0.1"
if "%MFF_STUDIO_PORT%"=="" set "MFF_STUDIO_PORT=3710"

if not exist "node_modules\" (
  echo [MFF Data Hub] Dependencies are not installed.
  echo Run INSTALL_DEPENDENCIES_WINDOWS.bat first.
  echo.
  pause
  exit /b 1
)

echo [MFF Data Hub] Starting Sync Studio server...
echo [MFF Data Hub] URL: http://%MFF_STUDIO_HOST%:%MFF_STUDIO_PORT%/sync
call npm run studio -- --host %MFF_STUDIO_HOST% --port %MFF_STUDIO_PORT% --open
if errorlevel 1 (
  echo.
  echo [MFF Data Hub] Sync Studio server failed.
  pause
  exit /b 1
)

echo.
echo [MFF Data Hub] Sync Studio server stopped.
pause
