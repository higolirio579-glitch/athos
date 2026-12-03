# Assina o APK alinhado com a ficha.jks, sem pedir senha (lê a que o guardar_senha_chave.ps1 guardou) e confere o certificado.
# Uso: .\assinar_apk.ps1 <alinhado.apk> <saida.apk>
param([Parameter(Mandatory)][string]$Alinhado, [Parameter(Mandatory)][string]$Saida)
$ErrorActionPreference = 'Stop'
$ESPERADO = '767ae12c6662e7afd03d42896ed89cb48916c3987b2592799a83dccdb94aebef' # SHA-256 do certificado no ar (CLAUDE.md)
$dir = Join-Path $env:USERPROFILE '.athos'
if (-not (Test-Path "$dir\ks.sec") -or -not (Test-Path "$dir\ficha.jks")) { throw 'Falta rodar guardar_senha_chave.ps1 (uma vez).' }
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'; $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
$bt = 'C:\Users\higol\AppData\Local\Android\Sdk\build-tools\36.0.0'
$sec = Get-Content "$dir\ks.sec" | ConvertTo-SecureString
$env:ATHOS_KS_PASS = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
try {
  & "$bt\apksigner.bat" sign --ks "$dir\ficha.jks" --ks-pass env:ATHOS_KS_PASS --ks-key-alias ficha --out $Saida $Alinhado
  if ($LASTEXITCODE -ne 0) { throw 'apksigner falhou.' }
} finally { Remove-Item Env:\ATHOS_KS_PASS -ErrorAction SilentlyContinue }
$certs = & "$bt\apksigner.bat" verify --print-certs $Saida | Out-String
if ($certs -notmatch $ESPERADO) { Remove-Item $Saida -Force; throw "Certificado diferente do que está no ar. APK apagado: o Android recusaria a atualização.`n$certs" }
Write-Host "Assinado e conferido: $Saida (certificado igual ao do app no ar)."
