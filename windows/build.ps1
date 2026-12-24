$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /optimize+ /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.Windows.Forms.dll /resource:key.txt,key.txt /out:FC-Helper-Setup.exe Helper.cs
if($LASTEXITCODE){throw 'Build failed'}
