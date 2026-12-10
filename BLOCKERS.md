# Blockers

## Needs the maintainer

No maintainer input is needed for the current implementation work. A hosted production deployment will need a target host and domain if neither is available when the release phase starts.

## Environment and verification

The current workspace has no Docker or Compose executable. Run the Compose smoke and restart tests on a Docker-capable runner and record the result in STATUS.md. The earlier direct MinIO binary download was unavailable in this workspace.
