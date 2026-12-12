@echo off
title IoT Motor Monitoring System - Launcher
color 0b

echo =====================================================================
echo    SMART PREDICTIVE MAINTENANCE FOR INDUSTRIAL MOTORS (IIoT + AI)
echo =====================================================================
echo  Cleaning stale processes and launching all 4 system components...
echo.

:: 0. Clean any stale listeners on 8000 / 3001 / 5173 and old launcher windows
powershell -NoProfile -Command "foreach ($p in 8000,3001,5173) { Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 } | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }; foreach ($t in @('1. AI Engine (Port 8000)','2. Backend Gateway (Port 3001)','3. Frontend SCADA Web (Port 5173)','4. Motor Simulator (Edge)')) { taskkill /F /T /FI ('WINDOWTITLE eq ' + $t + '*') 2>$null | Out-Null }"

:: 1. Launch AI Engine Microservice (FastAPI on Port 8000)
echo [1/4] Starting AI Inference Engine (FastAPI Port 8000)...
start "1. AI Engine (Port 8000)" cmd /k "cd /d "%~dp0ai-engine\api" && set OMP_NUM_THREADS=1 && set MKL_NUM_THREADS=1 && python -u -m uvicorn main:app --host 127.0.0.1 --port 8000"

echo       Waiting for AI Engine model initialization on :8000...
powershell -NoProfile -Command "for ($i=0; $i -lt 50; $i++) { try { $r = Invoke-RestMethod 'http://127.0.0.1:8000/health' -TimeoutSec 1; if ($r.status -eq 'healthy') { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
    echo [WARN] AI Engine did not respond within 25s; check window "1. AI Engine (Port 8000)".
) else (
    echo       AI Engine ready!
)

:: 2. Launch Fastify Gateway & Socket.IO (Port 3001)
echo [2/4] Starting Fastify Backend Gateway (Port 3001)...
start "2. Backend Gateway (Port 3001)" cmd /k "cd /d "%~dp0backend" && npm run dev"

echo       Waiting for Backend Gateway on :3001...
powershell -NoProfile -Command "for ($i=0; $i -lt 40; $i++) { try { $r = Invoke-RestMethod 'http://127.0.0.1:3001/health' -TimeoutSec 1; if ($r.status -eq 'ok') { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
    echo [WARN] Backend Gateway did not respond within 20s; check window "2. Backend Gateway (Port 3001)".
) else (
    echo       Backend Gateway ready!
)

:: 3. Launch React SCADA Dashboard (Port 5173)
echo [3/4] Starting SCADA Dashboard Frontend (Port 5173)...
start "3. Frontend SCADA Web (Port 5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"
timeout /t 2 /nobreak >nul

:: 4. Launch Edge Motor Simulator (2 Hz Telemetry per motor)
echo [4/4] Starting Motor Edge Simulator (3-Motor 2 Hz Telemetry)...
start "4. Motor Simulator (Edge)" cmd /k "cd /d "%~dp0simulator" && python -u main.py"

echo.
echo =====================================================================
echo  ALL 4 SYSTEM COMPONENTS LAUNCHED SUCCESSFULLY!
echo =====================================================================
echo  * AI Engine API:    http://127.0.0.1:8000/health
echo  * Backend Gateway:  http://127.0.0.1:3001/health
echo  * SCADA Dashboard:  http://localhost:5173
echo.
echo  To stop all services cleanly later, run: stop_all.bat
echo  To inject a fault for thesis demo, run in simulator/:
echo    python inject_fault.py --type spike --device MOTOR_INDUCTION_01
echo    python inject_fault.py --type drift --device MOTOR_INDUCTION_02
echo =====================================================================
echo.
pause