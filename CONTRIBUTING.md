# Contributing

Use Node.js 24 and the npm lockfile. Run `npm ci`, `npm ci --prefix sheets`, `npm ci --prefix mcp --ignore-scripts`, `npm run lint`, `npm run build` and `npm test` before submitting a pull request. For API or web changes, also run the integration and browser tests from the [CI workflow](.github/workflows/ci.yml) in a disposable environment. Describe behavior changes and include the test commands and results in your pull request. Keep credentials, local environment files, and personal data out of commits.

## First contributions

Pick one reproducible task, comment on the matching issue, use synthetic data, add a test and describe keyboard and mobile impact. Mentors can pair for a 15-minute setup and review one focused change at a time.

1. Test a Bengali upload label at 200% zoom.
2. Check Hindi expiry examples and invalid leap days.
3. Validate Marathi labels with a native speaker.
4. Add an offline retry screenshot.
5. Test saved PDF pages after refresh.
6. Check a revoked QR with a fake clock.
7. Check USB paths containing spaces.
8. Add a CSV fixture with Marathi commas and quotes.
9. Verify missing OCR language packs produce a helpful warning.
10. Document hotspot isolation on a test phone.
11. Check keyboard focus after closing the file menu.
12. Add checksum verification instructions for PowerShell.

## Where to start

Check whether someone is already working on the issue before starting. Try the [Hindi download link](https://github.com/itspsr/bharatbox/issues/97), [Sheets video accessibility](https://github.com/itspsr/bharatbox/issues/99) or [language links under a project path](https://github.com/itspsr/bharatbox/issues/100). If those are complete, browse [open starter issues](https://github.com/itspsr/bharatbox/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).
