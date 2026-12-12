@echo off
title IoT Motor Monitoring System - Stop All Services
echo =====================================================================
echo    STOPPING ALL IOT MOTOR MONITORING SERVICES
echo =====================================================================

echo [1/2] Releasing ports 8000 (AI Engine), 3001 (Backend), 5173 (Frontend)...
for %%p in (8000 3001 5173) do (
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R ":%%p .*LISTENING"') do (
        if not "%%a"=="0" (
            echo   - Terminating PID %%a listening on port %%p...
            taskkill /F /PID %%a >nul 2>&1
        )
    )
)

echo [2/2] Closing launcher service windows (including Edge Simulator)...
for %%w in (
    "1. AI Engine (Port 8000)"
    "2. Backend Gateway (Port 3001)"
    "3. Frontend SCADA Web (Port 5173)"
    "4. Motor Simulator (Edge)"
) do (
    taskkill /F /T /FI "WINDOWTITLE eq %%~w*" >nul 2>&1
)

echo.
echo All services stopped cleanly.
echo =====================================================================
pause
