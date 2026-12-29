# BharatBox Server Edition · 4.0.0-alpha.1

BharatBox is distributed under AGPL-3.0. This combined preview includes Homedroid 2.1.1 by sudiptacmd and contributors under GPL-3.0. The original licenses and notices remain in assets/server-notices. No affiliation or endorsement is implied.

The upstream Kotlin package, Android resources, dashboard and service runtime come from https://github.com/sudiptacmd/homedroid/tree/5b86a4457c891c0bbd79b52dc6bb7d5cab4c75f9 . Native executables come from the matching upstream release and their build scripts, dependency versions and patches are in its native directory. See THIRD_PARTY.md and assets/module-icons/LICENSES.txt.

BharatBox modifications on 30 December 2026 include Android manifest and resource integration, server entry and return navigation, a separate preview ID, server service defaults and update controls. Build instructions and corresponding integration sources are in mobile/server at https://github.com/itspsr/bharatbox . The original source and native build scripts are included alongside the CI artifact.

Only use this test edition with sample files on an isolated network. Server processes, modules and the cloud UI share Android app permissions and private storage. The dashboard and SSH are administrative interfaces. Never give untrusted users access or forward these ports publicly. The module runtime can download additional software. The server lock protects the server screens only.
