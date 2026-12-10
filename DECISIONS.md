# Project decisions

| Decision | Reason |
| --- | --- |
| AGPL-3.0-only license | Keeps the source available to users of modified network deployments under the license terms. |
| Same-origin Next.js proxy to NestJS | The browser uses HTTP-only session cookies and the API stays on the private application network. |
| PostgreSQL for metadata, S3 for file bytes | Database constraints enforce ownership and quota accounting. The storage endpoint can be configured independently. |
| Use an S3 emulator for local integration when MinIO is unavailable | Exercises multipart and authorization flows. The production Compose gate still requires real MinIO. |
| First-run deployment binds to loopback | Local deployment can be tested before a production HTTPS configuration is ready. |
| Use Univer's Apache-2.0 core for Sheets | The free core supplies spreadsheet editing and formulas. Charts and built-in XLSX exchange have commercial licensing restrictions. Evaluate separate open-source chart and file conversion options in P4 and verify their licenses before use. |
| Keep local AI opt-in and disabled by default | Installation and standard workspace use remain independent of model downloads and inference. |

Univer licensing references: [Open-source and commercial editions](https://univer.ai/about/) and [import/export integration](https://docs.univer.ai/guides/sheets/features/import-export).
