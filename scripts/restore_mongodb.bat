@echo off
setlocal enabledelayedexpansion

REM ==========================================================
REM NutriLens AI - Database Restore Runner
REM Usage: restore_mongodb.bat [OPTIONAL_SNAPSHOT_PATH]
REM ==========================================================

echo Starting NutriLens AI Database Restore...
if "%~1"=="" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "D:\nutrition-app\scripts\restore_mongodb.ps1"
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -File "D:\nutrition-app\scripts\restore_mongodb.ps1" -SnapshotPath "%~1"
)

if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] MongoDB restore failed with error code %ERRORLEVEL%
    exit /b %ERRORLEVEL%
)

echo [SUCCESS] MongoDB restore finished cleanly.
exit /b 0
