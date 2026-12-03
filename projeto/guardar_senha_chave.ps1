# Rode UMA vez, no seu terminal. Guarda a senha da ficha.jks criptografada (só o seu usuário do Windows consegue ler)
# e faz uma cópia da chave fora da pasta "uploads", que pode ser limpa. Nada disto vai para o repositório.
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:USERPROFILE '.athos'
$orig = 'C:\Users\higol\.claude\uploads\dc0eeb7a-7d88-40a9-897e-0a343cf211b3\fc51477e-ficha.jks'
New-Item -ItemType Directory -Force $dir | Out-Null
if (-not (Test-Path "$dir\ficha.jks")) {
  if (-not (Test-Path $orig)) { throw "Não achei a chave em $orig. Copie a sua ficha.jks para $dir\ficha.jks e rode de novo." }
  Copy-Item $orig "$dir\ficha.jks"
}
$sec = Read-Host 'Senha da chave ficha.jks (não aparece na tela)' -AsSecureString
# confere a senha agora, sem mostrá-la, para não descobrir o erro só no dia de publicar
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ATHOS_KS_PASS = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
try {
  & "$env:JAVA_HOME\bin\keytool.exe" -list -alias ficha -keystore "$dir\ficha.jks" -storepass:env ATHOS_KS_PASS *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Senha incorreta (ou alias ficha não existe). Nada foi guardado; rode de novo.' }
} finally { Remove-Item Env:\ATHOS_KS_PASS -ErrorAction SilentlyContinue }
$sec | ConvertFrom-SecureString | Set-Content "$dir\ks.sec"
Write-Host "Pronto. Senha guardada em $dir\ks.sec (criptografada para o seu usuário). Agora é só rodar assinar_apk.ps1."
