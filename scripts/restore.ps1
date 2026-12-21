<#
.SYNOPSIS
  Ripristina il database del Gestionale Officina da un file di backup.

.DESCRIPTION
  ATTENZIONE: i dati attuali vengono sostituiti con quelli del backup.
  Prima del ripristino viene creato automaticamente un backup di sicurezza
  dello stato attuale. Nessun backup viene mai cancellato.

.PARAMETER File
  Percorso del file .dump da ripristinare (es. .\backups\officina_20250101_120000.dump).
  Se omesso, vengono elencati i backup disponibili.

.PARAMETER Force
  Salta la richiesta di conferma.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\restore.ps1 .\backups\officina_20250101_120000.dump
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string]$File,
    [switch]$Force
)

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
$backupDir = Join-Path $repoRoot 'backups'

if (-not $File) {
    Write-Host "Uso: .\scripts\restore.ps1 <file-di-backup> [-Force]"
    Write-Host ""
    $list = @()
    if (Test-Path -LiteralPath $backupDir) {
        $list = @(Get-ChildItem -LiteralPath $backupDir -Filter '*.dump' | Sort-Object Name -Descending)
    }
    if ($list.Count -eq 0) {
        Write-Host "Nessun backup trovato in $backupDir"
    }
    else {
        Write-Host "Backup disponibili (dal piu' recente):"
        foreach ($f in $list) {
            $sizeKb = [math]::Round($f.Length / 1KB, 1)
            Write-Host ("  backups\{0}  ({1} KB, {2})" -f $f.Name, $sizeKb, $f.LastWriteTime.ToString('dd/MM/yyyy HH:mm'))
        }
    }
    exit 1
}

# Il percorso indicato e' relativo alla cartella da cui si lancia lo script
$resolved = Resolve-Path -LiteralPath $File -ErrorAction SilentlyContinue
if (-not $resolved) {
    Write-Host "ERRORE: file di backup non trovato: $File" -ForegroundColor Red
    exit 1
}
$dumpPath = $resolved.ProviderPath
if ((Get-Item -LiteralPath $dumpPath).Length -eq 0) {
    Write-Host "ERRORE: il file di backup e' vuoto: $dumpPath" -ForegroundColor Red
    exit 1
}

Push-Location -LiteralPath $repoRoot
try {
    $envFile = Join-Path $repoRoot '.env'
    $dbUser = Read-EnvValue -EnvFile $envFile -Name 'POSTGRES_USER' -Default 'officina'
    $dbName = Read-EnvValue -EnvFile $envFile -Name 'POSTGRES_DB' -Default 'officina'

    Write-Host ""
    Write-Host "ATTENZIONE: tutti i dati attuali del database '$dbName' verranno SOSTITUITI" -ForegroundColor Yellow
    Write-Host "con quelli del backup: $dumpPath" -ForegroundColor Yellow
    Write-Host "Prima verra' creato un backup di sicurezza dello stato attuale."
    Write-Host ""
    if (-not $Force) {
        $answer = Read-Host "Per continuare scrivere RIPRISTINA e premere Invio"
        if ($answer -cne 'RIPRISTINA') {
            Write-Host "Ripristino annullato. Nessuna modifica effettuata."
            exit 1
        }
    }

    Write-Host ""
    Write-Host "1/4 Backup di sicurezza dello stato attuale..."
    & (Join-Path $PSScriptRoot 'backup.ps1')
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERRORE: backup di sicurezza non riuscito. Ripristino interrotto, nessuna modifica effettuata." -ForegroundColor Red
        exit 1
    }

    $tmpInContainer = '/tmp/officina_restore.dump'
    $restoreOk = $false

    Write-Host "2/4 Arresto del backend..."
    docker compose stop backend
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERRORE: impossibile arrestare il backend. Ripristino interrotto." -ForegroundColor Red
        exit 1
    }

    try {
        Write-Host "3/4 Ripristino del database in corso..."
        docker compose cp $dumpPath "db:$tmpInContainer"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "ERRORE: impossibile copiare il backup nel container del database." -ForegroundColor Red
        }
        else {
            docker compose exec -T db pg_restore --clean --if-exists --no-owner -U $dbUser -d $dbName $tmpInContainer
            if ($LASTEXITCODE -eq 0) {
                $restoreOk = $true
            }
            else {
                Write-Host "ATTENZIONE: pg_restore ha segnalato degli errori (vedi messaggi sopra)." -ForegroundColor Yellow
            }
            docker compose exec -T db rm -f $tmpInContainer | Out-Null
        }
    }
    finally {
        Write-Host "4/4 Riavvio del backend..."
        docker compose start backend
    }

    if ($restoreOk) {
        Write-Host "Ripristino completato con successo." -ForegroundColor Green
        exit 0
    }
    Write-Host "Il ripristino potrebbe essere incompleto. Il backup di sicurezza si trova nella cartella 'backups'." -ForegroundColor Yellow
    exit 1
}
finally {
    Pop-Location
}
