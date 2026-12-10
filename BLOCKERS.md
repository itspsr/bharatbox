# Blockers

## Needs the maintainer

No maintainer input is needed for the current implementation work. A hosted production deployment will need a target host and domain if neither is available when the release phase starts.

## Environment and verification

The current workspace has no Docker or Compose executable. Use GitHub Actions for the Compose smoke and restart tests. P1 passed both in [run 48625067974](https://github.com/itspsr/bharatbox/actions/runs/48625067974).
