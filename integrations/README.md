# Platform previews

Use disposable test data on a private network. These packages are under test. No official store listing is implied.

| Platform | Entry point | Test on a fresh host |
| --- | --- | --- |
| CasaOS / ZimaOS | `casaos/Apps/BharatBox/docker-compose.yml` | Set AppID to bharatbox and PUBLIC_ORIGIN to the exact browser origin including port 18480. Verify the data at /DATA/AppData/bharatbox after restart. |
| Umbrel | `umbrel/umbrel-app-store.yml` | Use the contents of umbrel as a community store root. Check port 18480 through the Umbrel proxy, including access control for share links. |
| YunoHost | `yunohost/manifest.toml` | Use a dedicated domain and a host with Docker Compose v2. Test installation, change of domain, backup and restore with the YunoHost package checker. |

The CI runner replaces Umbrel and YunoHost gateways with loopback HTTP. It checks file retrieval after container replacement. Real platform installation, reverse proxies and full disaster recovery require separate device tests. Confirm both images can be pulled anonymously before distribution.
