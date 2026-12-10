@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title MFF Data Hub - 원클릭 런처

set "ACTIONS=%~dp0scripts\windows\mff-actions.ps1"

:MENU
cls
set "STATUS_LINE=상태 확인 중..."
for /f "usebackq delims=" %%S in (`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action status-line`) do set "STATUS_LINE=%%S"

echo.
echo  ============================================================
echo    MFF DATA HUB  ^|  원클릭 터미널 런처 (숫자 키만 누르세요)
echo  ============================================================
echo    !STATUS_LINE!
echo  ------------------------------------------------------------
echo.
echo   [1]  개발 서버 켜기 / 브라우저 열기  (127.0.0.1:3700)
echo   [2]  개발 서버 재시작
echo   [3]  Sync Studio 열기               (127.0.0.1:3710/sync)
echo   [4]  로컬 서버 모두 끄기            (3700 / 3710)
echo.
echo   [5]  빠른 검증                      (타입체크 + 테스트 + 린트)
echo   [6]  빌드 + Cloudflare Pages 배포   (dev 자동 중지 후 배포)
echo   [7]  전체 검증 후 배포              (검증 -^> 빌드 -^> 배포)
echo.
echo   [8]  Thanosvibs 데이터 동기화
echo   [9]  .next 캐시 초기화 + 개발 서버 재시작
echo   [G]  버튼 GUI 창 열기               (MFF_GUI.bat)
echo   [0]  종료
echo.
echo  ============================================================
choice /c 123456789G0 /n /m "  선택 > "

if errorlevel 11 goto END
if errorlevel 10 goto OPEN_GUI
if errorlevel 9 goto CLEAN_AND_DEV
if errorlevel 8 goto SYNC_THANOS
if errorlevel 7 goto DEPLOY_FULL
if errorlevel 6 goto DEPLOY
if errorlevel 5 goto CHECK
if errorlevel 4 goto STOP_ALL
if errorlevel 3 goto STUDIO
if errorlevel 2 goto DEV_RESTART
if errorlevel 1 goto DEV

:DEV
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action dev
timeout /t 2 /nobreak >nul
goto MENU

:DEV_RESTART
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action dev-restart
timeout /t 2 /nobreak >nul
goto MENU

:STUDIO
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action studio
timeout /t 2 /nobreak >nul
goto MENU

:STOP_ALL
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action stop-servers
timeout /t 2 /nobreak >nul
goto MENU

:CHECK
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action check
echo.
pause
goto MENU

:DEPLOY
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action deploy
echo.
pause
goto MENU

:DEPLOY_FULL
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action deploy-full
echo.
pause
goto MENU

:SYNC_THANOS
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action sync-thanosvibs
echo.
pause
goto MENU

:CLEAN_AND_DEV
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action clean-next
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ACTIONS%" -Action dev
timeout /t 2 /nobreak >nul
goto MENU

:OPEN_GUI
start "" "%~dp0MFF_GUI.bat"
goto END

:END
exit /b 0
