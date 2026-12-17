@echo off
setlocal enabledelayedexpansion

REM ==========================================================
REM NutriLens AI - Automated Production MongoDB Backup Runner
REM Suitable for Windows Task Scheduler or Manual Execution
REM ==========================================================

echo Starting NutriLens AI Database Backup...
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\nutrition-app\scripts\backup_mongodb.ps1"

if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] MongoDB backup failed with error code %ERRORLEVEL%
    exit /b %ERRORLEVEL%
)

echo [SUCCESS] MongoDB backup finished cleanly.
exit /b 0
