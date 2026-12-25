$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$version=(Get-Content ../fc-sbc-helper/manifest.json -Raw | ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid product version'}
$metadata=Join-Path $env:TEMP ("FC-Helper-{0}.cs" -f [guid]::NewGuid())
try {
@"
using System.Reflection;
[assembly: AssemblyTitle("FC SBC Helper Windows installer and updater")]
[assembly: AssemblyProduct("FC SBC Helper")]
[assembly: AssemblyCompany("zeynelkanarya")]
[assembly: AssemblyVersion("$version.0")]
[assembly: AssemblyFileVersion("$version.0")]
[assembly: AssemblyInformationalVersion("$version")]
"@ | Set-Content -LiteralPath $metadata -Encoding UTF8
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /optimize+ /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.Windows.Forms.dll /resource:key.txt,key.txt /out:FC-Helper-Setup.exe Helper.cs $metadata
if($LASTEXITCODE){throw 'Build failed'}
$info=(Get-Item ./FC-Helper-Setup.exe).VersionInfo
if($info.ProductName -cne 'FC SBC Helper' -or $info.ProductVersion -cne $version){throw 'Unexpected product metadata'}
} finally {
 if(Test-Path -LiteralPath $metadata){Remove-Item -LiteralPath $metadata}
}
