# Code signing policy

**Current status — unsigned.** FC SBC Helper is preparing a SignPath Foundation application. No certificate has been granted. The following attribution applies only to future builds actually signed through this program.

> Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/)

## Scope and responsibilities

Only the Windows installer and updater executable `FC-Helper-Setup.exe` built from this repository is in scope. The Chrome extension ZIP is distributed separately. A signature on the installer does not authenticate subsequent ZIP releases. The updater compares each ZIP against the SHA-256 digest published by GitHub.

- Author, committer and reviewer — [zeynelkanarya](https://github.com/zeynelkanarya)
- Signing approver — [zeynelkanarya](https://github.com/zeynelkanarya)

This is a single-maintainer project. The maintainer reviews external contributions before merge. Team members must use MFA on GitHub and SignPath. Each signing request requires explicit manual approval after review of the source commit, workflow and build output. Never sign local uploads or third-party executables.

## Build and verification

[GitHub Actions](.github/workflows/release.yml) builds the installer from [source](windows/Helper.cs) using [build.ps1](windows/build.ps1). Run the script on Windows with the .NET Framework compiler. Product name must be FC SBC Helper and product version must match the extension manifest. Before enabling signing, enforce these constraints in SignPath and link approved builds to their source commit. Publish a signed release only after checking its Authenticode signature.

For a downloaded file run `Get-AuthenticodeSignature .\FC-Helper-Setup.exe` in PowerShell. Current unsigned builds report `NotSigned`. Report unexpected signatures or file changes in [Issues](https://github.com/zeynelkanarya/FC-SBC-Helper/issues) without posting personal data or account details.

See the [privacy policy](PRIVACY.md) and [installation and removal instructions](README.md).
