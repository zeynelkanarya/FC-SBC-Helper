# FC SBC Helper privacy policy

FC SBC Helper is an independent Chrome extension with an optional Windows updater. The project operates no account service or analytics server.

- **EA Web App** — The extension reads challenge requirements, squad and item identifiers, club inventory, packs and market information in your active browser session. Actions you start, including repeated submissions, trades and pack openings, send game requests to [EA](https://www.ea.com/legal/privacy-policy). These can spend coins or consume cards. EA prohibits game automation.
- **FUTBIN** — Price and solution features can request player or challenge pages from [FUTBIN](https://www.futbin.com/privacy). The requested URLs can identify the cards or challenges being looked up. Leave these features disabled to avoid these lookups.
- **GitHub** — Version checks and Windows updates contact [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) for release metadata and downloads. The Windows updater sends its user agent and requests the public release files. It does not include game inventory or EA account details in those requests. Network providers receiving requests can see connection information such as IP addresses and request times.
- **Local data** — Settings, cached data and update information can remain in browser storage. Exported reports may contain game identifiers and transaction details. Review them before sharing. Delete saved reports separately. Removing the extension clears its extension storage. The Windows updater stores files and a previous version under `%LOCALAPPDATA%\FC-SBC-Helper` and registers a Chrome native messaging host for the current user. Follow the [removal instructions](README.md) to remove the host and local files.

For questions, contact [the maintainer](https://github.com/zeynelkanarya) through the project. Do not post private reports in public issues.
