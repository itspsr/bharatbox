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

