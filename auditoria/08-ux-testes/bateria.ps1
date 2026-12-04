# Roda a bateria das auditorias 3 a 7 + a desta. Uso: powershell -File bateria.ps1 <pasta web ou assets> <web|android> <NEWSV> <saida.txt>
param([string]$dir, [string]$mode, [string]$newsv, [string]$out)
$env:NODE_PATH = "$env:TEMP\pw\node_modules"; $env:NEWSV = $newsv; $env:KNOWN = ''
$root = Split-Path $PSScriptRoot -Parent
$dir = (Resolve-Path $dir).Path; $out = Join-Path (Get-Location).Path $out
$lista = @(
  @('04-treino-testes', 'smoke.js'), @('04-treino-testes', 'treino.js'), @('05-dieta-testes', 'dieta.js'),
  @('03-coach-testes', 'coach.js'), @('06-corrida-testes', 'corrida.js'), @('07-social-testes', 'social.js'), @('08-ux-testes', 'ux.js'))
"" | Out-File $out -Encoding utf8
foreach ($t in $lista) {
  $f = Join-Path (Join-Path $root $t[0]) $t[1]
  Push-Location (Split-Path $f -Parent)
  "=== $($t[0])/$($t[1]) ($mode)" | Out-File $out -Append -Encoding utf8
  $r = & node $f $dir $mode 2>&1 | ForEach-Object { "$_" }
  $r | Out-File $out -Append -Encoding utf8
  Pop-Location
}
"FIM" | Out-File $out -Append -Encoding utf8

