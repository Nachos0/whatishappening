import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { chooseLanguage, findScope, languages, localizedPath, scopeLabel, splitLanguage } from './languages.mjs';
import { BIG_NEWS_SCORE, DEVELOPING_SCORE, MAX_SNAPSHOT_AGE, createNewsService, newsSources, selectHeadline, selectWide } from './news.mjs';
import { countries, topics, wide, world } from './regions.mjs';
import { createTranslator } from './translations.mjs';

const style = readFileSync(new URL('./style.css', import.meta.url), 'utf8').trim();
const shareScript = readFileSync(new URL('./share.js', import.meta.url), 'utf8');
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const countriesByCode = new Map(countries.map((country) => [country.code, country]));
const browseTopics = [wide, ...topics];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

function pick(messages) {
  return messages[Math.floor(Math.random() * messages.length)];
}

function time(date, language) {
  return `<time datetime="${new Date(date).toISOString()}">${escapeHtml(language.clock.format(date))}</time>`;
}

function languageMenu(language, path) {
  const choices = languages.map(({ code, name, direction }) => `<li>
    <a href="${localizedPath(code, path || '/')}?lang=${code}" lang="${code}" dir="${direction}"${code === language.code ? ' aria-current="true"' : ''}>${escapeHtml(name)}</a>
  </li>`).join('');
  return `<details class="language-menu">
    <summary aria-label="${escapeHtml(language.language + ', ' + language.name)}">${escapeHtml(language.name)}</summary>
    <ul>${choices}</ul>
  </details>`;
}

function searchLinks(language, path) {
  if (!path) return '';
  const canonical = escapeHtml(language.origin + localizedPath(language.code, path));
  const alternates = languages.map(({ code }) =>
    `<link rel="alternate" hreflang="${code}" href="${escapeHtml(language.origin + localizedPath(code, path))}">`
  ).join('\n  ');
  return `<link rel="canonical" href="${canonical}">
  <meta property="og:url" content="${canonical}">
  ${alternates}
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(language.origin + path)}">`;
}

function layout(language, title, main, { path = '', footer = '', exit = false, share = '', description = language.copy.interface.description } = {}) {
  const { copy } = language;
  const linkTo = (route) => localizedPath(language.code, route);
  const exitNote = exit ? `<p class="exit-note">${escapeHtml(pick(copy.exit))}</p>` : '';
  const about = path === '/about' ? '' : `<a href="${linkTo('/about')}">${escapeHtml(copy.interface.about)}</a>`;
  const shareButton = share ? `<button type="button" class="share-link" hidden data-path="${path}"
    data-confirmation="${escapeHtml(share === 'serious' ? copy.sharing.copied : pick(copy.sharing.confirmations))}"
    data-failure="${escapeHtml(copy.sharing.failed)}">${escapeHtml(copy.sharing[share])}</button>` : '';
  const shareStatus = share ? '<p class="share-status" role="status"></p>' : '';
  return `<!doctype html>
<html lang="${language.code}" dir="${language.direction}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  ${searchLinks(language, path)}
  <style>${style}</style>
</head>
<body>
  <header class="masthead">
    <a class="brand" href="${linkTo('/')}"${path === '/' ? ' aria-current="page"' : ''}>${escapeHtml(language.brand)}</a>
    <nav class="page-links" aria-label="${escapeHtml(language.navigation)}">
      <a href="${linkTo('/wide')}"${path === '/wide' ? ' aria-current="page"' : ''}>${escapeHtml(language.wide)}</a>
      <a href="${linkTo('/browse')}"${path === '/browse' ? ' aria-current="page"' : ''}>${escapeHtml(language.browse)}</a>
      ${languageMenu(language, path)}
    </nav>
  </header>
  ${main}
  <footer>
    ${exitNote}
    <div class="footer-links">${footer ? `<span>${footer}</span>` : ''}${about}${shareButton}</div>
    ${shareStatus}
  </footer>
  ${share ? '<script src="/share.js" defer></script>' : ''}
</body>
</html>`;
}

function sourceLink({ url, source }) {
  return `<a href="${escapeHtml(url)}" dir="auto" rel="noopener noreferrer">${escapeHtml(source)}</a>`;
}

function newsLevel({ zone, score }, language) {
  const { meter, meterNotes } = language.copy.interface;
  const description = meterNotes[zone];
  const level = escapeHtml(language.zones[zone] + '. ' + description);
  return `<details class="meter-details">
    <summary aria-label="${escapeHtml(meter)}, ${level}" title="${escapeHtml(description)}">
      <span class="level-line" role="meter" aria-label="${escapeHtml(meter)}" aria-valuemin="0" aria-valuemax="100"
        aria-valuenow="${score}" aria-valuetext="${level}"
        style="--green-end: ${DEVELOPING_SCORE}%; --amber-end: ${BIG_NEWS_SCORE}%; --position: ${score}%">
        <span class="level-marker" aria-hidden="true"></span>
      </span>
    </summary>
    <p class="meter-note">${escapeHtml(description)}</p>
  </details>`;
}

function checkedTime(snapshot, language) {
  return snapshot?.checked ? escapeHtml(language.copy.interface.checked) + ' ' + time(snapshot.checked, language) : '';
}

async function displayStory(story, language, translate, includeSummary = false) {
  const neutralTitle = story.title.replace(/^(?:breaking(?: news)?|live(?: updates)?|developing(?: story)?)\s*[:–—]\s*/i, '').trim();
  const [headline, description] = await Promise.all([
    translate(neutralTitle || story.title, language.code),
    includeSummary && story.description ? translate(story.description, language.code) : undefined,
  ]);
  const needsOriginal = headline.language !== language.code || (description && description.language !== language.code);
  return { ...story, headline, description, needsOriginal };
}

function unavailablePage(language, scope, reason, label, options) {
  const { errors } = language.copy;
  const explanation = errors[reason];
  return layout(language, scope + ' · ' + errors.heading + ' | ' + language.site, `<main class="hero">
    ${label}
    <h1 class="headline">${escapeHtml(errors.heading)}</h1>
    <p class="summary">${escapeHtml(explanation)}</p>
    <p class="retry"><a href="${localizedPath(language.code, options.path)}">${escapeHtml(language.retry)}</a></p>
  </main>`, { ...options, description: scope + ' · ' + explanation });
}

function headlinePage(scope, snapshot, selection, language) {
  const name = scopeLabel(scope, language);
  const { copy } = language;
  const label = scope === world ? '' : `<p class="scope">${escapeHtml(name)}</p>`;
  const options = { path: scope.path, footer: checkedTime(snapshot, language) };

  if (selection.state === 'unavailable') {
    return unavailablePage(language, name, selection.reason, label, options);
  }

  const meter = newsLevel(selection, language);
  if (selection.state === 'quiet') {
    const title = name + ' · ' + copy.empty.quiet + ' | ' + language.site;
    const description = name + ' · ' + (selection.zone === 'green' ? copy.interface.greenPreview : copy.interface.amberPreview);
    return layout(language, title, `<main class="hero zone-${selection.zone}">
      ${label}
      <h1 class="quiet">${escapeHtml(copy.empty.quiet)}</h1>
      ${meter}
      <p class="editorial-subtitle">${escapeHtml(pick(copy[selection.zone]))}</p>
    </main>`, { ...options, description, exit: true, share: 'quiet' });
  }

  const { story } = selection;
  const sources = story.sources.map(sourceLink).join('');
  const { headline, description, needsOriginal } = story;
  const summary = description ? `<p class="summary" lang="${description.language}" dir="auto">${escapeHtml(description.text)}</p>` : '';
  const status = needsOriginal ? `<span>${escapeHtml(language.originalText)}</span>` : '';
  return layout(language, name + ' · ' + headline.text + ' | ' + language.site, `<main class="hero">
    <article class="story zone-${selection.zone}">
      ${label}
      <h1 class="headline" lang="${headline.language}" dir="auto">${escapeHtml(headline.text)}</h1>
      ${meter}
      ${summary}
      <div class="story-meta">${time(story.date, language)}<nav aria-label="${escapeHtml(copy.interface.sources)}">${sources}</nav>${status}</div>
    </article>
  </main>`, { ...options, description: name + ' · ' + (description?.text ?? headline.text), share: 'serious' });
}

function browsePage(snapshot, language, countriesOpen) {
  const now = Date.now();
  const link = (scope, zone) => {
    const name = scopeLabel(scope, language);
    const status = zone ? ` class="zone-${zone}" aria-label="${escapeHtml(name + ', ' + language.zones[zone])}"` : '';
    return `<li><a href="${localizedPath(language.code, scope.path)}"${status}>${escapeHtml(name)}</a></li>`;
  };
  const topicLinks = browseTopics.map((scope) => {
    const { zone } = scope === wide ? selectWide(snapshot, now) : selectHeadline(snapshot, scope, now);
    return link(scope, zone);
  }).join('');
  const countryLinks = language.directoryCountries.map((scope) => {
    const { zone } = selectHeadline(snapshot, scope, now);
    return { zone, markup: link(scope, zone) };
  });
  const activeCountries = countryLinks.filter(({ zone }) => zone === 'red').map(({ markup }) => markup).join('');
  const bigNews = activeCountries ? `<section class="directory-section" aria-labelledby="big-news-countries">
    <h2 id="big-news-countries">${escapeHtml(language.bigNewsCountries)}</h2>
    <ul>${activeCountries}</ul>
  </section>` : '';
  const choices = [...browseTopics, ...language.directoryCountries].map((scope) =>
    `<option value="${escapeHtml(scopeLabel(scope, language))}"></option>`).join('');
  const searchLabel = escapeHtml(language.scopeSearch);
  return layout(language, language.browse + ' | ' + language.site, `<main class="directory">
    <h1 class="directory-title">${escapeHtml(language.directory)}</h1>
    <form action="${localizedPath(language.code, '/find')}" method="get">
      <label class="visually-hidden" for="scope">${searchLabel}</label>
      <input id="scope" name="scope" list="scopes" placeholder="${searchLabel}" maxlength="100" required>
      <datalist id="scopes">${choices}</datalist>
      <button type="submit">${escapeHtml(language.open)}</button>
    </form>
    ${bigNews}
    <section class="directory-section" aria-labelledby="topics">
      <h2 id="topics">${escapeHtml(language.topicHeading)}</h2>
      <ul>${topicLinks}</ul>
    </section>
    <details class="directory-section country-directory" id="countries"${countriesOpen ? ' open' : ''}>
      <summary>${escapeHtml(language.countries)}</summary>
      <ul>${countryLinks.map(({ markup }) => markup).join('')}</ul>
    </details>
  </main>`, { path: '/browse' });
}

function widePage(snapshot, selection, language) {
  const { copy } = language;
  const options = { path: wide.path, footer: checkedTime(snapshot, language), description: copy.interface.wideIntro };
  const name = escapeHtml(copy.interface.wide);
  const intro = `<p class="wide-intro">${escapeHtml(copy.interface.wideIntro)}</p>`;
  if (selection.state === 'unavailable') {
    return unavailablePage(language, language.wide, selection.reason, `<p class="scope">${name}</p>`, options);
  }
  if (selection.state === 'quiet') {
    return layout(language, language.wide + ' · ' + copy.empty.wide + ' | ' + language.site, `<main class="hero">
      <p class="scope">${name}</p>${intro}
      <h1 class="quiet wide-empty">${escapeHtml(copy.empty.wide)}</h1>
    </main>`, { ...options, exit: true, share: 'quiet' });
  }

  const events = selection.stories.map(({ headline, countryCodes, sources, date, needsOriginal }) => {
    const locations = countryCodes.map((code) => {
      const country = countriesByCode.get(code);
      return `<a href="${localizedPath(language.code, country.path)}">${escapeHtml(scopeLabel(country, language))}</a>`;
    }).join('');
    const [primary, ...others] = sources;
    const status = needsOriginal ? `<span>${escapeHtml(language.originalText)}</span>` : '';
    return `<li class="wide-story">
      <nav class="wide-locations" aria-label="${escapeHtml(language.countries)}">${locations}</nav>
      <h2 lang="${headline.language}" dir="auto"><a href="${escapeHtml(primary.url)}" rel="noopener noreferrer">${escapeHtml(headline.text)}</a></h2>
      <p class="wide-meta">${time(date, language)}<bdi>${escapeHtml(primary.source)}</bdi>${others.map(sourceLink).join('')}${status}</p>
    </li>`;
  }).join('');
  return layout(language, language.wide + ' | ' + language.site, `<main class="overview">
    <h1 class="headline">${name}</h1>${intro}<ol class="wide-list">${events}</ol>
  </main>`, { ...options, share: 'serious' });
}

function missingPage(language) {
  const missing = language.copy.errors.missing;
  return layout(language, missing + ' | ' + language.site, `<main class="hero">
    <h1 class="headline">${escapeHtml(missing)}</h1>
    <p class="summary"><a href="${localizedPath(language.code, '/browse')}">${escapeHtml(language.browseAll)}</a></p>
  </main>`, { description: missing });
}

function aboutPage(language, snapshot) {
  const about = language.copy.about;
  const intro = about.intro.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('');
  const levels = Object.entries(about.levels).map(([zone, description]) =>
    `<div><dt class="zone-${zone}">${escapeHtml(language.zones[zone])}</dt><dd>${escapeHtml(description)}</dd></div>`
  ).join('');
  const sources = newsSources.map((source) => `<li>${sourceLink(source)}</li>`).join('');
  const measured = snapshot?.processedArticles > 0 && Date.now() - snapshot.checked <= MAX_SNAPSHOT_AGE;
  const statistic = measured ? `<p class="about-stat">${escapeHtml(about.statistic(snapshot.processedArticles.toLocaleString(language.locale)))}</p>` : '';

  return layout(language, language.copy.interface.about + ' | ' + language.site, `<main class="about">
    <h1 class="headline">${escapeHtml(about.heading)}</h1>
    <div class="about-intro">${intro}</div>
    <section aria-labelledby="method">
      <h2 id="method">${escapeHtml(about.method)}</h2>
      <p>${escapeHtml(about.scoring)}</p>
      <dl>${levels}</dl>
      <p>${escapeHtml(about.timing)}</p>
      <p>${escapeHtml(about.coverage)}</p>
      <h3>${escapeHtml(about.sources)}</h3>
      <ul class="about-sources">${sources}</ul>
      ${statistic}
    </section>
  </main>`, { path: '/about' });
}

function sitemap(snapshot, origin) {
  const now = Date.now();
  const paths = ['/about', '/browse'];
  if (selectWide(snapshot, now).state !== 'unavailable') paths.push('/wide');
  for (const scope of [world, ...topics, ...countries]) {
    if (selectHeadline(snapshot, scope, now).state !== 'unavailable') paths.push(scope.path);
  }
  const entries = paths.flatMap((path) => languages.map(({ code }) =>
    `  <url><loc>${escapeHtml(origin + localizedPath(code, path))}</loc></url>`
  )).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function publicOrigin(input) {
  if (!input) return '';
  const url = new URL(input);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('SITE_ORIGIN must be an HTTP or HTTPS origin without a path.');
  }
  return url.origin;
}

function send(res, method, status, body = '', headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(method === 'HEAD' ? undefined : body);
}

function createRequestHandler(getSnapshot, translate, origin) {
  const configuredOrigin = publicOrigin(origin);
  return async (req, res) => {
    const { method } = req;
    if (method !== 'GET' && method !== 'HEAD') {
      return send(res, method, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    }

    let url;
    let requestedPath;
    try {
      url = new URL(req.url, 'http://localhost');
      requestedPath = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
    } catch {
      return send(res, method, 400, 'Invalid URL');
    }

    const siteOrigin = configuredOrigin || 'http://127.0.0.1:' + req.socket.localPort;
    if (requestedPath === '/favicon.ico') return send(res, method, 204);
    if (requestedPath === '/share.js') return send(res, method, 200, shareScript, { 'Content-Type': 'text/javascript; charset=utf-8' });
    if (requestedPath === '/robots.txt') {
      return send(res, method, 200, `User-agent: *\nAllow: /\nSitemap: ${siteOrigin}/sitemap.xml\n`, { 'Content-Type': 'text/plain; charset=utf-8' });
    }

    const { code, path } = splitLanguage(requestedPath);
    const preference = chooseLanguage(url, req.headers, code);
    const language = { ...preference.language, origin: siteOrigin };
    const languageHeaders = { 'Content-Language': language.code };
    if (!code) languageHeaders.Vary = 'Accept-Language, Cookie';
    if (preference.remember) {
      const secure = siteOrigin.startsWith('https://') ? '; Secure' : '';
      languageHeaders['Set-Cookie'] = 'wih_language=' + language.code + '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax' + secure;
      languageHeaders['Cache-Control'] = 'no-store';
    }
    const reply = (status, body, headers) => send(res, method, status, body, { ...languageHeaders, ...headers });
    const linkTo = (route) => localizedPath(language.code, route);

    if (path === '/countries') return reply(code ? 308 : 302, '', { Location: linkTo('/browse') + '?show=countries#countries' });
    if (path === '/topics') return reply(code ? 308 : 302, '', { Location: linkTo('/browse') + '#topics' });
    if (path === '/find') {
      const value = (url.searchParams.get('scope') ?? '').slice(0, 100);
      const scope = findScope(value, language);
      return scope ? reply(303, '', { Location: linkTo(scope.path) }) : reply(404, missingPage(language));
    }

    const scope = path === '/' ? world : path.slice(1).includes('/') ? undefined : findScope(path.slice(1), language);
    const shortPath = scope?.path ?? (path === '/browse' || path === '/about' ? path : '');
    const isSitemap = requestedPath === '/sitemap.xml';
    if (!shortPath && !isSitemap) return reply(404, missingPage(language));

    const countriesOpen = path === '/browse' && url.searchParams.get('show') === 'countries';
    if (shortPath) {
      const destination = linkTo(shortPath);
      const explicitChoice = url.searchParams.has('lang');
      if (!code || url.pathname !== destination || explicitChoice) {
        const suffix = countriesOpen ? '?show=countries' : '';
        return reply(code && !explicitChoice ? 308 : 302, '', { Location: destination + suffix });
      }
    }

    let snapshot;
    try {
      snapshot = await getSnapshot();
    } catch (error) {
      console.error('[news]', error);
    }
    if (isSitemap) return send(res, method, 200, sitemap(snapshot, siteOrigin), { 'Content-Type': 'application/xml; charset=utf-8' });
    if (path === '/browse') return reply(200, browsePage(snapshot, language, countriesOpen));
    if (path === '/about') return reply(200, aboutPage(language, snapshot));
    if (scope === wide) {
      const selection = selectWide(snapshot);
      selection.stories = await Promise.all(selection.stories.map((story) => displayStory(story, language, translate)));
      return reply(selection.state === 'unavailable' ? 503 : 200, widePage(snapshot, selection, language));
    }

    const selection = selectHeadline(snapshot, scope);
    if (selection.state === 'story') selection.story = await displayStory(selection.story, language, translate, true);
    const status = selection.state === 'unavailable' ? 503 : 200;
    return reply(status, headlinePage(scope, snapshot, selection, language));
  };
}

export function createApp(getSnapshot = createNewsService(), translate = createTranslator(), { origin = process.env.SITE_ORIGIN } = {}) {
  return createServer(createRequestHandler(getSnapshot, translate, origin));
}

const deploymentDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const deploymentOrigin = process.env.SITE_ORIGIN || (deploymentDomain ? 'https://' + deploymentDomain : undefined);
export default createRequestHandler(createNewsService(fetch, { waitForRefresh: true }), createTranslator(), deploymentOrigin);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000);
  const getSnapshot = createNewsService();
  const app = createApp(getSnapshot);
  app.listen(port, '127.0.0.1', () => {
    console.log('What Is Happening is running at http://127.0.0.1:' + app.address().port);
    void getSnapshot();
  });
}
