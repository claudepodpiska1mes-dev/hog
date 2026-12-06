# Installs selected third-party skills into .claude/skills of this project.
# Run from the project root in VS Code terminal (PowerShell):
#   powershell -ExecutionPolicy Bypass -File scripts\install-skills.ps1

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$SkillsDir   = Join-Path $ProjectRoot ".claude\skills"
$Tmp         = Join-Path $env:TEMP "hogwarts-skills-download"

# repo (owner/name) => skill folder names to take from it
$Wanted = [ordered]@{
  "supabase/agent-skills"     = @("supabase-postgres-best-practices")
  "softaworks/agent-toolkit"  = @("database-schema-designer", "react-useeffect", "qa-test-planner", "commit-work")
  "pbakaus/impeccable"        = @("impeccable")
}

# Our own project skills — never overwrite them
$Protected = @("session-handoff", "supabase-secure-rpc", "hogwarts-ui", "minigame-builder")

New-Item -ItemType Directory -Force -Path $SkillsDir | Out-Null
if (Test-Path $Tmp) { Remove-Item -Recurse -Force $Tmp }
New-Item -ItemType Directory -Force -Path $Tmp | Out-Null

$installed = @(); $missing = @()

foreach ($repo in $Wanted.Keys) {
  $safe = $repo -replace "/", "__"
  $zip  = Join-Path $Tmp "$safe.zip"
  $dir  = Join-Path $Tmp $safe
  Write-Host "Downloading $repo ..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri "https://github.com/$repo/archive/HEAD.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $dir -Force

  foreach ($name in $Wanted[$repo]) {
    if ($Protected -contains $name) { Write-Host "  skip $name (project skill)" -ForegroundColor Yellow; continue }
    # find a folder with this name that contains SKILL.md, wherever it is in the repo
    $src = Get-ChildItem -Path $dir -Recurse -Directory -Filter $name |
           Where-Object { Test-Path (Join-Path $_.FullName "SKILL.md") } |
           Select-Object -First 1
    if ($null -eq $src) { $missing += "$repo -> $name"; Write-Host "  NOT FOUND: $name" -ForegroundColor Red; continue }
    $dst = Join-Path $SkillsDir $name
    if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
    Copy-Item -Recurse -Path $src.FullName -Destination $dst
    # keep the license next to the skill
    $lic = Get-ChildItem -Path $dir -Depth 1 -File | Where-Object { $_.Name -match '^LICENSE' } | Select-Object -First 1
    if ($lic) { Copy-Item $lic.FullName (Join-Path $dst "LICENSE-upstream") -Force }
    "Source: https://github.com/$repo  (downloaded $(Get-Date -Format yyyy-MM-dd))" | Out-File (Join-Path $dst "SOURCE.txt") -Encoding utf8
    $installed += $name
    Write-Host "  installed $name" -ForegroundColor Green
  }
}

Remove-Item -Recurse -Force $Tmp
Write-Host ""
Write-Host "Installed: $($installed -join ', ')" -ForegroundColor Green
if ($missing.Count) { Write-Host "Not found: $($missing -join '; ')" -ForegroundColor Red }
Write-Host "Now open Claude Code and say: 'проверь новые скилы'" -ForegroundColor Cyan
