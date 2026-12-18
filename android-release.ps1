param([switch]$SkipSync, [switch]$PackageOnly, [switch]$Offline, [string]$InitScript)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!$env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\sdk" }
if (Test-Path 'C:\Program Files\Android\Android Studio\jbr\bin\java.exe') {
    $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
}
$tools = Join-Path $env:ANDROID_HOME 'build-tools\34.0.0'
if (!(Test-Path "$tools\apksigner.bat")) { throw 'Android build-tools 34.0.0 required' }
if (!$SkipSync) {
    npm.cmd run android:sync
    if ($LASTEXITCODE) { throw 'Capacitor sync failed' }
}
$flags = @('--console=plain','--max-workers=3')
if (!$InitScript -and (Test-Path '.android-build/init.gradle')) { $InitScript = '.android-build/init.gradle' }
if ($InitScript) { $flags += @('-I', (Resolve-Path $InitScript).Path) }
if ($Offline) { $flags += '--offline' }
$target = if ($PackageOnly) { ':app:packageRelease' } else { ':app:assembleRelease' }
& .\android\gradlew.bat -p android $target @flags
if ($LASTEXITCODE) { throw 'Android release build failed' }
$dir = Join-Path $PSScriptRoot '.android-build\signing'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$store = Join-Path $dir 'najva.p12'
$secret = Join-Path $dir 'password.dpapi'
if (!(Test-Path $secret)) {
    if (Test-Path $store) { throw 'Restore the original signing password' }
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    $secure = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    ConvertFrom-SecureString $secure | Set-Content -LiteralPath $secret
}
$secure = ConvertTo-SecureString (Get-Content -LiteralPath $secret)
$apk = Join-Path $PSScriptRoot 'Najva.apk'
try {
    $env:NAJVA_SIGN_PASSWORD = [Net.NetworkCredential]::new('', $secure).Password
    if (!(Test-Path $store)) {
        & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -alias najva -keystore $store -storetype PKCS12 -storepass:env NAJVA_SIGN_PASSWORD -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Najva Android'
        if ($LASTEXITCODE) { throw 'Key generation failed' }
    }
    & "$tools\apksigner.bat" sign --ks $store --ks-key-alias najva --ks-pass env:NAJVA_SIGN_PASSWORD --out $apk 'android\app\build\outputs\apk\release\app-release-unsigned.apk'
    if ($LASTEXITCODE) { throw 'APK signing failed' }
} finally { Remove-Item Env:NAJVA_SIGN_PASSWORD -ErrorAction SilentlyContinue }
& "$tools\apksigner.bat" verify --verbose $apk
if ($LASTEXITCODE) { throw 'APK verification failed' }
Get-FileHash -Algorithm SHA256 $apk
