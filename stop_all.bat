@echo off
title IoT Motor Monitoring System - Stop All Services
echo =====================================================================
echo    STOPPING ALL IOT MOTOR MONITORING SERVICES
echo =====================================================================

echo [1/2] Releasing ports 8000, 3001, 5173 and closing service windows...
powershell -NoProfile -Command "foreach ($p in 8000,3001,5173) { Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 } | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }; foreach ($t in @('1. AI Engine (Port 8000)','2. Backend Gateway (Port 3001)','3. Frontend SCADA Web (Port 5173)','4. Motor Simulator (Edge)')) { taskkill /F /T /FI ('WINDOWTITLE eq ' + $t + '*') 2>$null | Out-Null }"

echo [2/2] All services stopped cleanly.
echo =====================================================================
pause