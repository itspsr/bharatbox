# Search and discovery for BharatBox

## Google Search Console

1. Sign in with the account that generated the existing HTML verification file. In [Search Console](https://search.google.com/search-console/) choose **Add property → URL prefix** and enter exactly `https://itspsr.github.io/bharatbox/` including the trailing slash. A Domain property for github.io is outside this project’s control.
2. Select HTML file verification. Compare Google's requested filename and contents with [the uploaded verification file](https://itspsr.github.io/bharatbox/google8aece5a027c75839.html). If the account requests another file, publish the new file unchanged under docs alongside the existing files. Click **Verify**. Retain the file after success. Do not use a filename as a meta token.
3. Select **Indexing → Sitemaps**. Enter `sitemap.xml` when the project prefix is prefilled. Otherwise submit [the full sitemap URL](https://itspsr.github.io/bharatbox/sitemap.xml). Confirm the final URL has exactly one bharatbox path. Check the last read date and any errors.
4. Inspect the home URL, /guides/, /alternatives/ and one translated article using the full project URLs. Run **Test live URL**. Check crawling, canonical and rendered content. Request indexing for key pages once. Repeated submissions cannot guarantee inclusion.
5. Review page indexing and search performance after 7, 14 and 30 days. Filter country to India, group queries by intent and check Google-selected canonicals for language variants. Preserve existing URLs when improving copy.
6. Use [Rich Results Test](https://search.google.com/test/rich-results) on the deployed homepage and a comparison. Valid Schema.org data does not guarantee a Google feature. Do not invent reviews to meet software rich result requirements.

[Google sitemap report](https://support.google.com/webmasters/answer/7451001) · [Verification](https://support.google.com/webmasters/answer/9008080)

## Bing and IndexNow

Import the verified property at [Bing Webmaster Tools](https://www.bing.com/webmasters/) or add the URL manually. If Bing offers a meta tag, put only its supplied msvalidate.01 value on the project homepage and verify after deployment. No Bing verification token is bundled. Submit the same sitemap and inspect a sample page.

The public IndexNow verification file is scoped to the project. After deployment, run `python scripts/indexnow.py https://itspsr.github.io/bharatbox/guides/` for a changed URL. With no arguments it submits the whole inventory. Use full submission only for a substantial rollout. HTTP 202 means received pending checks. It does not establish indexing by Bing or Yandex. [Protocol](https://www.indexnow.org/documentation)

Only [host-root robots](https://itspsr.github.io/robots.txt) can set crawler rules for this host. If you control the user site, append the project sitemap directive to that file while preserving other projects' policies. The project robots file alone cannot do that.

## Repository discovery

Keep the existing website address. The current About copy describes self-hosted Google Drive and Photos alternatives. A shorter optional description is “Open-source family cloud for India on your own laptop and HDD. Test local photo backup, file sharing and private documents with BharatBox beta.”

In the repository About gear, review the existing 20 topics. Keep self-hosted, google-photos-alternative, google-drive-alternative, cloud-storage, photo-backup and personal-cloud. Consider replacing reminders, notes, spreadsheet and mcp-server with nextcloud-alternative, open-source-cloud, family-photo-backup and india if family discovery takes priority over technical discovery.

## Optional root domain

Consider bharatbox.in only after checking availability, rights and cost. No domain has been purchased. Verify both properties first. Record every existing public path using the sitemap, preserve verification files and make an old-to-new mapping. For example, /bharatbox/guides/ should reach /guides/ on the new host.

Prepare a staging build with the new origin, remove the project prefix from root paths and update metadata, alternates, social images, manifests, service worker scope, internal links, README, robots, schema and the SEO scripts and tests. Update IndexNow host and key location separately. Enable HTTPS and test all downloads.

Configure a permanent single-hop 301 or 308 for each old URL to the corresponding new page. GitHub Pages does not provide arbitrary per-path server rules. Test the actual redirects from the default address after setting the custom domain. A proxy on the new host cannot change responses from github.io. Keep the old deployment available if the platform cannot provide the required mapping. Never send all articles to the homepage. Test query strings and final status, publish a fresh root sitemap and monitor both properties. Keep redirects for at least one year and preferably longer. Rankings may fluctuate.

[Google site moves](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes) · [GitHub custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)
