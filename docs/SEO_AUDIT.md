# BharatBox Pages audit · 21 December 2026

Baseline 5b56daf. Fetched 32 published HTML documents over HTTPS, all 200 and byte-identical to checkout. Excluded both plain Google ownership challenges. All canonical targets matched. The existing site check resolved 1,298 local references including README files. External destinations and field Core Web Vitals require separate monitoring.

Lengths are characters. Images count missing alt / missing dimensions. Headings count H1/H2/H3. Social counts OG/Twitter fields. Language counts alternate links.

|Path|Title|Description|Headings|Anchors|Images|Social|JSON-LD|Languages|
|---|---:|---:|---|---:|---|---|---:|---:|
|docs/about.html|44|155|1/0/3|35|0/0|6/3|1|2|
|docs/android.html|48|128|1/2/16|47|0/0|6/3|1|2|
|docs/api.html|51|128|1/0/1|31|0/0|6/3|1|2|
|docs/bharatbox-vs-google-drive.html|41|138|1/3/0|36|0/0|6/3|1|2|
|docs/bharatbox-vs-immich.html|51|139|1/3/0|36|0/0|6/3|1|2|
|docs/bharatbox-vs-nextcloud.html|52|137|1/3/0|36|0/0|6/3|1|2|
|docs/community.html|21|49|1/4/8|51|0/0|6/3|1|2|
|docs/compare.html|52|150|1/2/0|43|0/0|6/3|1|2|
|docs/data.html|51|124|1/0/1|31|0/1|6/3|1|2|
|docs/demo.html|55|152|1/0/8|36|0/0|6/3|1|2|
|docs/docs.html|53|141|1/0/6|36|0/0|6/3|1|2|
|docs/download.html|51|145|1/1/3|51|0/0|6/3|1|2|
|docs/explore.html|34|130|1/21/22|113|0/8|7/5|2|2|
|docs/faq.html|28|37|1/0/0|30|0/0|6/3|1|2|
|docs/hi/index.html|48|113|1/9/10|56|0/0|5/4|1|4|
|docs/hindi.html|36|96|1/9/0|45|0/0|6/3|1|2|
|docs/hinglish/index.html|49|112|1/9/10|56|0/0|5/4|1|4|
|docs/home-nas-india.html|47|116|1/2/0|32|0/0|6/3|1|2|
|docs/icloud-storage-full.html|49|97|1/2/0|33|0/0|6/3|1|2|
|docs/index.html|50|136|1/11/10|78|0/3|5/4|1|4|
|docs/ios.html|52|150|1/0/2|32|0/0|6/3|1|2|
|docs/personal-cloud-no-subscription.html|57|103|1/2/0|32|0/0|6/3|1|2|
|docs/phone.html|56|138|1/8/3|51|0/0|6/3|1|2|
|docs/photos.html|49|133|1/2/3|38|0/2|6/3|1|2|
|docs/pocket-demo.html|30|112|1/0/0|3|0/0|4/3|0|0|
|docs/privacy.html|48|136|1/0/6|30|0/0|6/3|1|2|
|docs/roadmap.html|19|50|1/4/9|69|0/0|6/3|1|2|
|docs/server.html|54|154|1/1/9|49|0/0|6/3|1|2|
|docs/storage.html|57|144|1/5/3|51|0/0|6/3|1|2|
|docs/test.html|26|79|1/8/0|54|0/0|6/3|1|2|
|docs/try.html|34|96|1/0/0|6|0/2|4/3|0|0|
|docs/tv.html|40|152|1/0/0|0|0/1|5/3|0|0|

## Findings and priorities

* Keep the English, Hindi and Latin Hindi homepage cluster and localized canonicals. Add real translated articles and reciprocal alternates. Preserve existing demo states, release anchors, language and theme controls.
* Mobile LCP candidates include the 19,472 and 80,412 byte WebP hero variants. Match preload to sizes to avoid duplicate requests. Keep system fonts and inline critical styles. Defer new behavior and keep heavy media out of article headers. Check older previews for layout shifts. Reserve image space and avoid eager video downloads.
* Check the phone menu at narrow widths and keyboard focus inside scrollable comparisons. Avoid fixed article widths. Use actual links for navigation and native disclosure elements for answers.
* No sitemap at baseline. Project robots file allowed crawling but lacked discovery. Only the host root controls crawling. Existing site tests explicitly banned a sitemap, so replace that obsolete rule with coverage checks.
* Add missing metadata and breadcrumb coverage. Validate structured answers against visible copy. Search appearance and indexing remain search engine decisions.

## Deployment and retest

The 21 December rollout added 35 indexable pages and one noindex error template. The full [URL and query map](CONTENT_PLAN.md#keyword-and-url-map) includes comparison, setup, use-case and translated destinations. Navigation now connects the three hubs with the existing downloads and demo. A shared safety drill appears across related articles. The comparison rows, decision examples and next steps vary by task.

* Confirmed all 67 sitemap URLs over public HTTPS with status 200, matching absolute canonical, parseable JSON-LD and matching HTML at rollout. The two Google verification files and 404 template are intentionally outside the sitemap.
* The sitemap and Pages workflows completed on af745a3. IndexNow received 67 URLs with status 202. This is a receipt, not evidence of inclusion. [Search Console steps](SEARCH_CONSOLE.md) cover account-side checks and domain migration.
* Nu HTML Checker 26.12.17 returned zero HTML errors for all 68 documents. HTML5 parsing was also checked. Existing heading order, placeholder images, invalid link states and a footer contrast issue were addressed. Dynamic file inputs keep directory selection through JavaScript.
* The site checker resolved 1,550 local references including README references and separately checked absolute project links, images, metadata, language clusters and headline structure. 32 distinct official reference URLs were probed. One missing DigiLocker reference was removed. Apple returned 429 for two support URLs. Google Cloud, CISA and MEGA returned 403 to this checker. Those five external references still need an independent check.
* JSON-LD expansion against the published Schema.org context processed 68 blocks and 219 top-level nodes. FAQ text and setup steps have local consistency tests. Google Rich Results eligibility is separate and was not verified in the hosted testing UI.
* The 35 new pages have distinct 1200 × 630 preview cards. Older pages retain shared language artwork. Mobile and desktop sample checks at 360 and 1280 pixels found no document-level horizontal overflow. Wide matrices scroll within their own region. The homepage had three URL-based languages at baseline. Other existing language controls were preserved. Full testing on physical devices remains outstanding.

### Mobile Lighthouse

Scores use Lighthouse 12 and headless Chromium 133 with the mobile preset. Before and after are static local previews at the same project path. The public run traversed the network proxy. A production baseline could not be retrieved reliably before publishing. Results are lab snapshots, not field Core Web Vitals or a ranking forecast.

|Page and environment|Performance|Accessibility|Best practices|SEO|
|---|---:|---:|---:|---:|
|English homepage before, local|100|100|100|100|
|English homepage after, local|100|100|100|100|
|English homepage after, public|95|100|100|100|
|Hindi and Hinglish homepages after, local|100|100|100|100|
|404 template, local|100|100|100|63|

The 404 template intentionally disallows indexing. Do not remove noindex to raise its score. The public English homepage recorded 1.4 s LCP, zero CLS and 10 ms total blocking time. Measure INP with real visits. The following new-page runs were made on the local build before the final social card and description refresh.

|New page|Performance|Accessibility|Best practices|SEO|
|---|---:|---:|---:|---:|
|[alternatives/](https://itspsr.github.io/bharatbox/alternatives/)|100|100|100|100|
|[alternatives/cloudreve-alternative.html](https://itspsr.github.io/bharatbox/alternatives/cloudreve-alternative.html)|100|100|100|100|
|[alternatives/digilocker-vs-bharatbox.html](https://itspsr.github.io/bharatbox/alternatives/digilocker-vs-bharatbox.html)|100|100|100|100|
|[alternatives/dropbox-onedrive-mega-alternative.html](https://itspsr.github.io/bharatbox/alternatives/dropbox-onedrive-mega-alternative.html)|100|100|100|100|
|[alternatives/google-drive-alternative.html](https://itspsr.github.io/bharatbox/alternatives/google-drive-alternative.html)|100|100|100|100|
|[alternatives/google-photos-alternative.html](https://itspsr.github.io/bharatbox/alternatives/google-photos-alternative.html)|100|100|100|100|
|[alternatives/icloud-alternative.html](https://itspsr.github.io/bharatbox/alternatives/icloud-alternative.html)|100|100|100|100|
|[alternatives/immich-alternative.html](https://itspsr.github.io/bharatbox/alternatives/immich-alternative.html)|100|100|100|100|
|[alternatives/nextcloud-alternative.html](https://itspsr.github.io/bharatbox/alternatives/nextcloud-alternative.html)|100|100|100|100|
|[alternatives/opencloud-alternative.html](https://itspsr.github.io/bharatbox/alternatives/opencloud-alternative.html)|100|100|100|100|
|[guides/](https://itspsr.github.io/bharatbox/guides/)|100|100|100|100|
|[guides/321-backup-rule-for-families.html](https://itspsr.github.io/bharatbox/guides/321-backup-rule-for-families.html)|100|100|100|100|
|[guides/backup-photos-without-monthly-fee.html](https://itspsr.github.io/bharatbox/guides/backup-photos-without-monthly-fee.html)|100|100|100|100|
|[guides/external-hdd-photo-backup.html](https://itspsr.github.io/bharatbox/guides/external-hdd-photo-backup.html)|100|100|100|100|
|[guides/free-cloud-storage-india.html](https://itspsr.github.io/bharatbox/guides/free-cloud-storage-india.html)|100|100|100|100|
|[guides/free-personal-server-at-home.html](https://itspsr.github.io/bharatbox/guides/free-personal-server-at-home.html)|100|100|100|100|
|[guides/google-photos-to-self-hosted-migration.html](https://itspsr.github.io/bharatbox/guides/google-photos-to-self-hosted-migration.html)|100|100|100|100|
|[guides/old-laptop-ko-cloud-banaye.html](https://itspsr.github.io/bharatbox/guides/old-laptop-ko-cloud-banaye.html)|100|100|100|100|
|[guides/open-source-cloud-storage.html](https://itspsr.github.io/bharatbox/guides/open-source-cloud-storage.html)|100|100|100|100|
|[guides/pendrive-portable-cloud.html](https://itspsr.github.io/bharatbox/guides/pendrive-portable-cloud.html)|100|100|100|100|
|[guides/remote-access-tailscale-home-cloud.html](https://itspsr.github.io/bharatbox/guides/remote-access-tailscale-home-cloud.html)|100|100|100|100|
|[guides/self-hosted-photo-backup.html](https://itspsr.github.io/bharatbox/guides/self-hosted-photo-backup.html)|100|100|100|100|
|[hi/alternatives/google-drive-alternative.html](https://itspsr.github.io/bharatbox/hi/alternatives/google-drive-alternative.html)|100|100|100|100|
|[hi/alternatives/google-photos-alternative.html](https://itspsr.github.io/bharatbox/hi/alternatives/google-photos-alternative.html)|100|100|100|100|
|[hi/guides/free-cloud-storage-india.html](https://itspsr.github.io/bharatbox/hi/guides/free-cloud-storage-india.html)|100|100|100|100|
|[hi/guides/google-photos-to-self-hosted-migration.html](https://itspsr.github.io/bharatbox/hi/guides/google-photos-to-self-hosted-migration.html)|100|100|100|100|
|[hinglish/alternatives/google-drive-alternative.html](https://itspsr.github.io/bharatbox/hinglish/alternatives/google-drive-alternative.html)|100|100|100|100|
|[hinglish/alternatives/google-photos-alternative.html](https://itspsr.github.io/bharatbox/hinglish/alternatives/google-photos-alternative.html)|100|100|100|100|
|[hinglish/guides/free-cloud-storage-india.html](https://itspsr.github.io/bharatbox/hinglish/guides/free-cloud-storage-india.html)|100|100|100|100|
|[hinglish/guides/free-personal-server-at-home.html](https://itspsr.github.io/bharatbox/hinglish/guides/free-personal-server-at-home.html)|100|100|100|100|
|[hinglish/guides/google-photos-to-self-hosted-migration.html](https://itspsr.github.io/bharatbox/hinglish/guides/google-photos-to-self-hosted-migration.html)|100|100|100|100|
|[use-cases/](https://itspsr.github.io/bharatbox/use-cases/)|100|100|100|100|
|[use-cases/family-photo-vault.html](https://itspsr.github.io/bharatbox/use-cases/family-photo-vault.html)|100|100|100|100|
|[use-cases/small-shop-documents.html](https://itspsr.github.io/bharatbox/use-cases/small-shop-documents.html)|100|100|100|100|
|[use-cases/student-study-hub.html](https://itspsr.github.io/bharatbox/use-cases/student-study-hub.html)|100|100|100|100|

The original rollout exposed a navigation regression in the GitHub Chromium job. New footer links displaced the final Back to top link. Restored the original keyboard ordering on all affected pages and ran the unmodified tests/browser_setup.py locally. All tests passed at 360, 768 and 1440 pixels. The final local Lighthouse homepage retest measured 100 in all categories across the three languages. The public score above was collected before the footer order adjustment. All 35 dedicated JPEG cards were fetched and compared byte for byte with the generated assets.
