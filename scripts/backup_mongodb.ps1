<#
.SYNOPSIS
    NutriLens AI - Automated Production MongoDB Backup & Retention Utility
.DESCRIPTION
    Creates timestamped mongodump snapshots of the NutriLens database.
    Enforces a strict 7-day retention policy, safely pruning expired backups.
    Sanitizes database credentials in logs.
#>

param(
    [string]$EnvFile = "D:\nutrition-app\backend\.env",
    [string]$BackupRootDir = "D:\nutrition-app\backups",
    [int]$RetentionDays = 7
)

$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " NutriLens AI - Automated Database Backup Utility" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Locate mongodump binary
$ToolPaths = @(
    "D:\nutrition-app\tools\bin\mongodump.exe",
    "C:\Program Files\MongoDB\Tools\bin\mongodump.exe",
    (Get-Command mongodump.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
)

$MongoDumpBin = $null
foreach ($path in $ToolPaths) {
    if ($path -and (Test-Path $path)) {
        $MongoDumpBin = $path
        break
    }
}

if (-not $MongoDumpBin) {
    Write-Error "CRITICAL: mongodump.exe could not be located. Please install MongoDB Database Tools."
    exit 1
}

Write-Host "[INFO] Using mongodump binary: $MongoDumpBin" -ForegroundColor Gray

# 2. Extract MONGO_URI from environment file safely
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

# Mask credentials for safe logging
$MaskedUri = $MongoUri -replace '(?<=://)[^@]+@', '***:***@'
Write-Host "[INFO] Target Database: $MaskedUri" -ForegroundColor Gray

# 3. Create timestamped destination directory
$Timestamp = (Get-Date).ToString("yyyyMMdd_HHmmss")
$BackupFolder = "backup_$Timestamp"
$TargetDir = Join-Path $BackupRootDir $BackupFolder

if (-not (Test-Path $BackupRootDir)) {
    New-Item -ItemType Directory -Path $BackupRootDir -Force | Out-Null
}

New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
Write-Host "[INFO] Snapshot Destination: $TargetDir" -ForegroundColor Green

# 4. Execute mongodump
Write-Host "[INFO] Executing database dump..." -ForegroundColor Yellow

$DumpArgs = @(
    "--uri=$MongoUri",
    "--out=$TargetDir"
)

$DumpProcess = Start-Process -FilePath $MongoDumpBin -ArgumentList $DumpArgs -NoNewWindow -Wait -PassThru

if ($DumpProcess.ExitCode -ne 0) {
    Write-Error "CRITICAL: mongodump failed with exit code $($DumpProcess.ExitCode)"
    exit $DumpProcess.ExitCode
}

# Verify that files were dumped
$DumpedFiles = Get-ChildItem -Path $TargetDir -Recurse -File
if ($DumpedFiles.Count -eq 0) {
    Write-Error "CRITICAL: mongodump exited 0 but no database collections were written."
    exit 1
}

$TotalBytes = ($DumpedFiles | Measure-Object -Property Length -Sum).Sum
$TotalKb = [Math]::Round($TotalBytes / 1024, 2)
Write-Host "[SUCCESS] Snapshot created successfully! ($($DumpedFiles.Count) files, $TotalKb KB)" -ForegroundColor Green

# 5. Enforce 7-Day Retention Policy
Write-Host "`n[INFO] Enforcing $RetentionDays-Day Retention Policy in: $BackupRootDir" -ForegroundColor Gray
$CutoffDate = (Get-Date).AddDays(-$RetentionDays)

$AllBackups = Get-ChildItem -Path $BackupRootDir -Directory | Where-Object { $_.Name -like "backup_*" } | Sort-Object CreationTime

$DeletedCount = 0
foreach ($backup in $AllBackups) {
    # Delete if older than 7 days, but always preserve at least the 2 most recent backups regardless of age
    if ($backup.CreationTime -lt $CutoffDate -and ($AllBackups.Count - $DeletedCount) -gt 2) {
        Write-Host "  [PRUNE] Removing expired backup: $($backup.Name) (Created: $($backup.CreationTime))" -ForegroundColor DarkYellow
        Remove-Item -Path $backup.FullName -Recurse -Force
        $DeletedCount++
    } else {
        Write-Host "  [RETAIN] Retaining active backup: $($backup.Name) (Created: $($backup.CreationTime))" -ForegroundColor Cyan
    }
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Backup Complete! Active Backups: $($AllBackups.Count - $DeletedCount) (Pruned: $DeletedCount)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
exit 0
