@echo off
setlocal enabledelayedexpansion
echo ========================================
echo   InstantAssist - Restart Services
echo ========================================
echo.

REM Kill all existing services by port
echo [CLEANUP] Stopping all running services...
echo.

echo   Stopping Frontend (Port 5173)...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":5173" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)

echo   Stopping Backend (Port 3000)...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":3000" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)

echo   Stopping ML Service (Port 8000)...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":8000" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)

REM Kill any remaining node processes
taskkill /F /IM node.exe >nul 2>&1

REM Kill any remaining python processes
taskkill /F /IM python.exe >nul 2>&1

echo   All services cleaned up!
echo.
timeout /t 2 /nobreak >nul

REM Check if MySQL is running
echo [1/4] Checking MySQL...
netstat -ano | findstr ":3306" >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo WARNING: MySQL may not be running on port 3306
    echo Please start MySQL before continuing
    pause
)

echo [2/4] Starting Python ML Service...
start "ML Service (Port 8000)" cmd /k "cd backend\services\ml-service && python server.py"
timeout /t 3 /nobreak >nul

echo [3/4] Starting Node.js Backend...
start "Backend (Port 3000)" cmd /k "cd backend && npm start"
timeout /t 5 /nobreak >nul

echo [4/4] Starting React Frontend...
start "Frontend (Port 5173)" cmd /k "cd frontend && npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo ========================================
echo   All services started!
echo ========================================
echo.
echo   Frontend:    http://localhost:5173
echo   Backend:     http://localhost:3000
echo   ML Service:  http://localhost:8000
echo   Voice Input: Web Speech API (Browser-based)
echo.
echo   Press any key to open browser...
pause >nul
start http://localhost:5173

