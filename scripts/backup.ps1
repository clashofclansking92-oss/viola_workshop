<#
.SYNOPSIS
  Crea un backup del database del Gestionale Officina.

.DESCRIPTION
  Esegue pg_dump (formato custom) dentro il container "db" e copia il file in
  .\backups\officina_AAAAMMGG_HHMMSS.dump nella cartella del progetto.
  I backup esistenti NON vengono mai cancellati o sovrascritti.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\backup.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

function Read-EnvValue {
    param([string]$EnvFile, [string]$Name, [string]$Default)
    if (Test-Path -LiteralPath $EnvFile) {
        foreach ($line in Get-Content -LiteralPath $EnvFile) {
            if ($line -match "^\s*$Name\s*=\s*(.*)$") {
                $value = $Matches[1].Trim().Trim('"').Trim("'")
                if ($value -ne '') { return $value }
            }
        }
    }
    return $Default
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $repoRoot
try {
    $envFile = Join-Path $repoRoot '.env'
    if (-not (Test-Path -LiteralPath $envFile)) {
        Write-Host "ATTENZIONE: file .env non trovato, uso i valori predefiniti (utente/database 'officina')." -ForegroundColor Yellow
    }
    $dbUser = Read-EnvValue -EnvFile $envFile -Name 'POSTGRES_USER' -Default 'officina'
    $dbName = Read-EnvValue -EnvFile $envFile -Name 'POSTGRES_DB' -Default 'officina'

    $backupDir = Join-Path $repoRoot 'backups'
    if (-not (Test-Path -LiteralPath $backupDir)) {
        New-Item -ItemType Directory -Path $backupDir | Out-Null
    }

    $timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $fileName = "officina_$timestamp.dump"
    $target = Join-Path $backupDir $fileName
    if (Test-Path -LiteralPath $target) {
        Write-Host "ERRORE: esiste gia' un backup con nome $fileName. Riprovare tra un secondo." -ForegroundColor Red
        exit 1
    }
    $tmpInContainer = "/tmp/$fileName"

    Write-Host "Creazione backup del database '$dbName' in corso..."
    docker compose exec -T db pg_dump -U $dbUser -d $dbName -Fc -f $tmpInContainer
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERRORE: pg_dump non riuscito. Il container del database e' avviato? (docker compose ps)" -ForegroundColor Red
        exit 1
    }

    docker compose cp "db:$tmpInContainer" "backups/$fileName"
    $copyExit = $LASTEXITCODE
    docker compose exec -T db rm -f $tmpInContainer | Out-Null
    if ($copyExit -ne 0) {
        Write-Host "ERRORE: impossibile copiare il backup dal container." -ForegroundColor Red
        exit 1
    }

    if (-not (Test-Path -LiteralPath $target) -or (Get-Item -LiteralPath $target).Length -eq 0) {
        Write-Host "ERRORE: il file di backup risulta vuoto o mancante: $target" -ForegroundColor Red
        exit 1
    }

    $sizeKb = [math]::Round((Get-Item -LiteralPath $target).Length / 1KB, 1)
    Write-Host "Backup completato: $target ($sizeKb KB)" -ForegroundColor Green
    Write-Host "Consiglio: copiare periodicamente la cartella 'backups' su un disco esterno."
    exit 0
}
finally {
    Pop-Location
}
