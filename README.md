# What Is Happening

A minimal local site with a thin news meter for the world, each country, and each topic. Green and amber say **nothing.** Red shows one major headline and its sources. If data is stale, feeds are down, or the selected country has insufficient coverage, the site says **we have no idea.**

## Run locally

Run this command from the project folder with Node.js 22 or later.

~~~powershell
node server.mjs
~~~

Open [127.0.0.1:3000](http://127.0.0.1:3000). Keep the terminal running while you use the site. Press Ctrl+C to stop it. Set PORT to change the default port. NEWS_TIME_ZONE changes the display time zone from Asia/Baghdad.

Try /iraq, /iq, /japan, /economy, /ai, /energy, /education, /transport, /law, or /browse. Country paths accept English names, two-letter codes, and names in the current interface language. /wide lists red-zone events with a country match and groups overlapping reports. /about explains the news sources, classification, and coverage.

Short URLs such as /iraq and /ai open in the visitor’s saved language or preferred browser language, with English as the fallback. Explicit URLs such as /ar/iraq, /en/ai, and /fr/world open directly in that language. The language menu switches between English, Arabic, French, and Spanish and remembers the choice. Copied links use the short URL, so the recipient can read in their own language. Country-code shortcuts such as /ar for Argentina and /fr for France still work.

The selected language also applies to headlines and summaries. The server translates the public news text on demand using MyMemory and caches the result. Source links open the publisher’s article. If a translation is unavailable, the page labels the original English text.

The server checks the last 24 hours of publicly accessible feeds from BBC News, Al Jazeera, NPR, France 24, Africanews, CNA, ABC News Australia, CBC News, Ars Technica, and GDACS. It scores the strongest matching report using impact rules, with a boost when different monitored outlets cover the same event. Major reported events and official red alerts can qualify on their own. The level is an automated estimate based on the monitored feeds and the place names they mention.

Pages are server-rendered with inline CSS and zero package dependencies. A small optional script copies page links when the browser supports clipboard writing.

## Deploy to Vercel

Import this repository into Vercel and use the repository root as the project root. `vercel.json` selects the Node framework and the default build and output settings. Vercel builds `server.mjs` as the server entry point, and `package.json` selects Node.js 24. The project has no application dependencies or required API keys.

You can also deploy from this folder with the Vercel CLI.

~~~powershell
npx vercel deploy
npx vercel deploy --prod
~~~

The first command creates a preview. After verifying it, use the second command for production. For a custom domain, connect it in Vercel and set `SITE_ORIGIN` to its HTTPS address in the Production environment. Otherwise the app uses Vercel's production URL, with the deployment URL as a fallback. Keep Vercel system environment variables enabled when relying on automatic URL selection.

Verify `/`, `/iraq`, `/ar/iraq`, `/wide`, `/robots.txt`, and `/sitemap.xml` on the deployed site. The feed and translation caches are stored in each running instance. A new instance may need to fetch live headlines on its first news request.

If the deployed address shows Vercel’s `NOT_FOUND`, check that the production deployment uses the commit containing `vercel.json` and that the project's Root Directory points to the folder containing that file and `server.mjs`. Test the deployment's direct URL before checking a custom domain.

## Search setup for a public launch

Set SITE_ORIGIN to the site’s public HTTPS origin, such as https://whatishappening.net, when configuring the public host. The application uses that address for canonical links, language alternates, and /sitemap.xml. /robots.txt points crawlers to the sitemap. The sitemap lists localized pages with current coverage and the Browse and About pages. Short URLs remain available as entry links.

After the public site is reachable, verify the domain in Google Search Console and submit /sitemap.xml. The local preview uses its loopback address and isn’t reachable by search engines.
