<#
.SYNOPSIS
    NutriLens AI - Disaster Recovery & Database Restore Utility
.DESCRIPTION
    Restores the NutriLens database from a specified mongodump snapshot folder.
    Supports dry-run verification and live drop-and-restore.
#>

param(
    [string]$SnapshotPath,
    [string]$EnvFile = "D:\nutrition-app\backend\.env",
    [switch]$DropExisting,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " NutriLens AI - Database Restore & Disaster Recovery" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Locate mongorestore binary
$ToolPaths = @(
    "D:\nutrition-app\tools\bin\mongorestore.exe",
    "C:\Program Files\MongoDB\Tools\bin\mongorestore.exe",
    (Get-Command mongorestore.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
)

$MongoRestoreBin = $null
foreach ($path in $ToolPaths) {
    if ($path -and (Test-Path $path)) {
        $MongoRestoreBin = $path
        break
    }
}

if (-not $MongoRestoreBin) {
    Write-Error "CRITICAL: mongorestore.exe could not be located. Please install MongoDB Database Tools."
    exit 1
}

# 2. Extract MONGO_URI
$MongoUri = "mongodb://127.0.0.1:27017/nutrition_app"
if (Test-Path $EnvFile) {
    $EnvContent = Get-Content $EnvFile
    foreach ($line in $EnvContent) {
        if ($line -match '^\s*MONGO_URI\s*=\s*(.+)$') {
            $MongoUri = $matches[1].Trim().Trim('"').Trim("'")
            break
        }
    }
}

$MaskedUri = $MongoUri -replace '(?<=://)[^@]+@', '***:***@'
Write-Host "[INFO] Target Database: $MaskedUri" -ForegroundColor Gray

# 3. Locate snapshot
if (-not $SnapshotPath) {
    # Default to the most recent backup folder in D:\nutrition-app\backups
    $LatestBackup = Get-ChildItem -Path "D:\nutrition-app\backups" -Directory | Where-Object { $_.Name -like "backup_*" } | Sort-Object CreationTime -Descending | Select-Object -First 1
    if (-not $LatestBackup) {
        Write-Error "No backup snapshots found in D:\nutrition-app\backups. Please provide -SnapshotPath explicitly."
        exit 1
    }
    $SnapshotPath = $LatestBackup.FullName
}

if (-not (Test-Path $SnapshotPath)) {
    Write-Error "Snapshot path does not exist: $SnapshotPath"
    exit 1
}

Write-Host "[INFO] Restoring from snapshot: $SnapshotPath" -ForegroundColor Yellow

# 4. Construct mongorestore arguments
$RestoreArgs = @(
    "--uri=$MongoUri"
)

if ($DropExisting) {
    Write-Host "[WARNING] --drop enabled: Target collections will be dropped and replaced." -ForegroundColor Red
    $RestoreArgs += "--drop"
}

if ($DryRun) {
    Write-Host "[INFO] --dryRun enabled: Simulating restore without altering database." -ForegroundColor Yellow
    $RestoreArgs += "--dryRun"
}

# Append the database dump path
$DbDumpDir = Join-Path $SnapshotPath "nutrition_app"
if (Test-Path $DbDumpDir) {
    $RestoreArgs += "--dir=$DbDumpDir"
} else {
    $RestoreArgs += "--dir=$SnapshotPath"
}

Write-Host "[INFO] Executing mongorestore..." -ForegroundColor Yellow
$RestoreProcess = Start-Process -FilePath $MongoRestoreBin -ArgumentList $RestoreArgs -NoNewWindow -Wait -PassThru

if ($RestoreProcess.ExitCode -ne 0) {
    Write-Error "CRITICAL: mongorestore failed with exit code $($RestoreProcess.ExitCode)"
    exit $RestoreProcess.ExitCode
}

Write-Host "==========================================================" -ForegroundColor Green
Write-Host " Database Restore Completed Successfully!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
exit 0
