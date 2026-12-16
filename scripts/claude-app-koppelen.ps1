# Zet de Bouwblok-koppeling in de instellingen van de Claude-app (claude_desktop_config.json).
# Bestaande instellingen blijven staan; van een bestaand bestand wordt eerst een reservekopie gemaakt.
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:APPDATA 'Claude'
$file = Join-Path $dir 'claude_desktop_config.json'
$script = (Resolve-Path (Join-Path $PSScriptRoot '..\mcp\bouwblok-mcp.mjs')).Path
$node = (Get-Command node).Source

if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$config = [ordered]@{}
if (Test-Path $file) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  Copy-Item $file "$file.reserve-$stamp"
  Write-Host "Reservekopie: $file.reserve-$stamp"
  $raw = [IO.File]::ReadAllText($file)
  if ($raw.Trim()) { $config = $raw | ConvertFrom-Json }
}
if ($config -is [System.Collections.IDictionary]) { $config = [pscustomobject]$config }
if (-not $config.PSObject.Properties['mcpServers']) {
  $config | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{})
}
$entry = [pscustomobject]@{ command = $node; args = @($script) }
if ($config.mcpServers.PSObject.Properties['bouwblok']) { $config.mcpServers.bouwblok = $entry }
else { $config.mcpServers | Add-Member -NotePropertyName bouwblok -NotePropertyValue $entry }

$json = $config | ConvertTo-Json -Depth 20
[IO.File]::WriteAllText($file, $json, (New-Object System.Text.UTF8Encoding $false))
Write-Host "Klaar: Bouwblok staat in $file"
Write-Host $json
