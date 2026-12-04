import { countryCodesIn, normalize } from './regions.mjs';

const HOUR = 60 * 60_000;
const STORY_WINDOW = 24 * HOUR;
const FRESH_FOR = 5 * 60_000;
export const MAX_SNAPSHOT_AGE = 15 * 60_000;
export const DEVELOPING_SCORE = 40;
export const BIG_NEWS_SCORE = 70;

const feeds = [
  { name: 'BBC News', type: 'general', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { name: 'BBC News', type: 'economy', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { name: 'Al Jazeera', type: 'general', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { name: 'NPR', type: 'general', url: 'https://feeds.npr.org/1004/rss.xml' },
  { name: 'NPR', type: 'economy', url: 'https://feeds.npr.org/1006/rss.xml' },
  { name: 'France 24', type: 'general', url: 'https://www.france24.com/en/rss' },
  { name: 'Africanews', type: 'general', url: 'https://www.africanews.com/feed/rss' },
  { name: 'CNA', type: 'general', url: 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511' },
  { name: 'ABC News Australia', type: 'general', url: 'https://www.abc.net.au/news/feed/51120/rss.xml' },
  { name: 'CBC News', type: 'general', url: 'https://www.cbc.ca/cmlink/rss-world' },
  { name: 'CBC News', type: 'economy', url: 'https://www.cbc.ca/cmlink/rss-business' },
  { name: 'Ars Technica', type: 'ai', url: 'https://arstechnica.com/ai/feed/' },
  { name: 'Global Disaster Alert and Coordination System (GDACS)', type: 'official', url: 'https://www.gdacs.org/xml/rss_24h.xml' },
];

export const newsSources = [...new Map(feeds.map(({ name, url }) => [name, { source: name, url }])).values()];

const rules = [
  { topics: ['politics', 'conflict'], weight: 91,
    pattern: /\b(?:declares? martial law|military seizes power|overthrows? (?:the )?government|government (?:falls|overthrown|toppled)|(?:ousted|overthrown|toppled) in (?:a )?coup|suspends? (?:the )?constitution|annuls? (?:the )?(?:presidential|national) election|signs? (?:a |the )?peace (?:deal|treaty|agreement))\b/i },
  { topics: ['politics'], weight: 74,
    pattern: /\b(?:(?:wins?|won) (?:the |a )?(?:presidential|national|general) election|thousands (?:of (?:people|protesters|demonstrators|supporters) )?(?:rally|march|protest|demonstrate)|(?:president|prime minister) (?:resigns?|steps down|ousted)|election winner\b[^.!?]{0,40}\breturns? from exile)\b/i },
  { topics: ['conflict'], weight: 94,
    pattern: /\b(?:declares? war|declaration of war|full.scale invasion|launch(?:es|ed)? (?:a |an )?(?:ground |military )?invasion|nuclear (?:strike|attack|detonation)|ceasefire (?:takes effect|begins|collapses))\b/i },
  { topics: ['economy'], weight: 88,
    pattern: /\b(?:sovereign default|defaults? on (?:its |national |sovereign )?debt|currency collapse|banking collapse|systemic banking crisis|stock markets? crash|markets? (?:plunge|tumble) (?:\d{2,}%|in worst)|emergency capital controls|marketwide (?:trading halt|circuit breaker))\b/i },
  { topics: ['economy'], weight: 72,
    pattern: /\b(?:central bank|Fed|ECB|Bank of England|Bank of Japan) (?:raises?|cuts?) (?:its |key |benchmark )?(?:interest |policy )?rates?\b/i },
  { topics: ['disasters'], weight: 86,
    pattern: /\b(?:(?:deadly|devastating|magnitude [789](?:\.\d+)?) earthquake|tsunami warning|catastrophic flood\w*|category [45] (?:hurricane|cyclone|typhoon)|mass evacuations?|thousands (?:of people )?(?:displaced|evacuated)|(?:explosion|fire|leak) at [\w -]{0,40}nuclear (?:centre|center|plant|facility))\b/i },
  { topics: [], weight: 82,
    pattern: /\b(?:mass casualties|hundreds (?:of people )?(?:killed|dead|feared dead))\b/i },
  { topics: ['health'], weight: 90,
    pattern: /\b(?:(?:WHO|World Health Organization) declares?[^.!?]{0,65}(?:emergency|pandemic)|public health emergency of international concern|declares? (?:a |the )?pandemic|international health emergency)\b/i },
  { topics: ['technology'], weight: 77,
    pattern: /\b(?:(?:global|worldwide|nationwide) (?:internet|communications|payment|power|network|IT) (?:outage|blackout)|global outage (?:grounds|disrupts|hits|halts)|cyberattack (?:cripples|shuts down) (?:the |a )?(?:national |nationwide )?(?:power grid|banking system))\b/i },
  { topics: ['climate'], weight: 77,
    pattern: /\b(?:signs? (?:a |the )?(?:global|binding) climate (?:treaty|agreement)|unprecedented (?:global|continental) (?:heat emergency|climate disaster)|record.breaking El Ni.o|(?:abandons?|scraps?) (?:its |the )?(?:20\d{2} |national )?(?:climate|emissions) target(?:s)?|(?:strongest|most intense) El Ni.o (?:on record|since))\b/i },
  { topics: ['science'], weight: 76,
    pattern: /\b(?:first (?:confirmed )?human (?:landing|mission) on mars|first (?:confirmed )?evidence of extraterrestrial life|first successful (?:human |clinical )?cure for (?:HIV|Alzheimer.s disease))\b/i },
  { topics: ['ai', 'technology'], weight: 74,
    pattern: /\b(?:(?:launches?|releases?)\b[^.!?]{0,45}\b(?:flagship|frontier) (?:AI |language )?models?|(?:passes?|enacts?|adopts?|signs?)\b[^.!?]{0,45}\b(?:AI|artificial intelligence) (?:acts?|laws?|regulations?|bans?)|(?:AI|artificial intelligence) (?:acts?|laws?|regulations?|bans?) (?:take|takes) effect)\b/i },
  { topics: ['energy'], weight: 76,
    pattern: /\b(?:(?:national|nationwide|countrywide) (?:power outage|blackout)|power grid (?:collapses?|fails?)|(?:major|key) (?:oil|gas) pipeline (?:shuts down|closed|halted))\b/i },
  { topics: ['education'], weight: 73,
    pattern: /\b(?:nationwide teachers? (?:strike|walkout)|nationwide (?:public )?school closures?|(?:schools?|universities) close nationwide)\b/i },
  { topics: ['transport'], weight: 75,
    pattern: /\b(?:passenger (?:plane|jet|train) (?:crashes?|derails?)|all (?:domestic |international )?flights (?:grounded|suspended)|nationwide (?:rail|train|transit) (?:strike|shutdown))\b/i },
  { topics: ['law'], weight: 73,
    pattern: /\b(?:Supreme Court|Constitutional Court) (?:overturns?|strikes down|upholds?)\b[^.!?]{0,45}\b(?:ban|law|policy|constitutional amendment)\b/i },
  { topics: ['politics'], weight: 49,
    pattern: /\b(?:coup|protests? intensif(?:y|ies)|nationwide protests?|coalition talks|election dispute|constitutional crisis)\b/i },
  { topics: ['economy'], weight: 48,
    pattern: /\b(?:sanctions|job market shrinks|fall in [\w .'-]{2,20} jobs|loses? [\d,]+ jobs|markets? (?:slide|fall|rally)|inflation (?:rises?|falls?)|new tariffs?)\b/i },
  { topics: ['conflict'], weight: 52,
    pattern: /\b(?:air\s?strikes?|missile strikes?|drone strikes?|cross.border attacks?|peacekeeping force|military escalation)\b/i },
  { topics: ['disasters'], weight: 54,
    pattern: /\b(?:powerful earthquake|severe flood\w*|wildfires? spread\w*|flood\w* damage\w*|storm damage|evacuation orders?)\b/i },
  { topics: ['health'], weight: 52,
    pattern: /\b(?:confirmed outbreak|outbreak spreads?|first cases?|health emergency|hospital crisis)\b/i },
  { topics: ['technology'], weight: 51,
    pattern: /\b(?:cyber.attack|security alert|cyber security alert|data breach|service outage)\b/i },
  { topics: ['ai'], weight: 48,
    pattern: /\b(?:AI|artificial intelligence) (?:safety rules|model updates?|investigations?|restrictions?|regulations?)\b/i },
  { topics: ['energy'], weight: 52,
    pattern: /\b(?:fuel shortages?|pipeline shutdown|power shortages?|oil production cuts?)\b/i },
  { topics: ['education'], weight: 46,
    pattern: /\b(?:teachers? strike|school closures?)\b/i },
  { topics: ['transport'], weight: 46,
    pattern: /\b(?:rail disruption|flight cancellations?)\b/i },
];

const topicSignals = {
  politics: /\b(?:elections?|government|president|parliament|prime minister|senate|demonstrations?|protests?|rally)\b/i,
  economy: /\b(?:economy|economic|inflation|jobs report|tariffs?|trade|markets?|rates?|currency|central bank|banks?|oil prices?)\b/i,
  conflict: /\b(?:wars?|conflict|troops|army|military|ceasefire|rockets?|shelling|missiles?|fighting|invasion)\b/i,
  disasters: /\b(?:earthquakes?|flood\w*|storms?|cyclones?|hurricanes?|tsunamis?|wildfires?|landslides?|evacuations?)\b/i,
  health: /\b(?:health|hospital|disease|virus|outbreak|vaccine|vaccination|medicine|pandemic)\b/i,
  technology: /\b(?:cyber|tech|technology|computing|AI|internet|software|chips?|semiconductors?)\b/i,
  science: /\b(?:science|scientists?|researchers?|study|spacecraft|astronom\w*|clinical trials?)\b/i,
  climate: /\b(?:climate|emissions|El Ni.o|La Ni.a|global warming|heatwaves?)\b/i,
  ai: /\b(?:AI|artificial intelligence|machine learning|chatbots?|large language models?|LLMs?|ChatGPT|OpenAI|Anthropic)\b/i,
  energy: /\b(?:energy|electricity|power grid|blackouts?|oil|natural gas|nuclear power|solar power|fuel|pipelines?)\b/i,
  education: /\b(?:schools?|teachers?|universit(?:y|ies)|education|students?|curriculum)\b/i,
  transport: /\b(?:transport|trains?|rail(?:way)?|airport|flights?|airlines?|aviation|shipping|ferries|public transit)\b/i,
  law: /\b(?:courts?|judges?|rulings?|trials?|laws?|justice|convictions?|lawsuits?|verdicts?)\b/i,
};
const tentative = /\b(?:could|might|may (?:be|soon|have|face)|what if|opinion|explainer|fact check|simulation|false alarm|rumou?rs?|anniversary|drill|claims?|warns? of|(?:risk|fears?|threat) of)\b/i;
const stopwords = new Set(
  'about after amid been before being between during from have hoped into killed latest live major many more most news over said says some that their them than this they under update upon with would year years'.split(' ')
);

export function decodeXml(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, key) => {
    if (!key.startsWith('#')) return Object.hasOwn(entities, key) ? entities[key] : entity;
    const code = key[1].toLowerCase() === 'x' ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function field(item, name) {
  const body = item.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '\\s*>', 'i'))?.[1] ?? '';
  return decodeXml(body).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function articleUrl(value) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.protocol = 'https:';
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith('utm_') || key === 'cmp') url.searchParams.delete(key);
    }
    return url.href;
  } catch {
    return null;
  }
}

export function parseFeed(xml, feed) {
  if (!/<rss\b[\s\S]*<channel\b/i.test(xml) || !/<\/rss>(?:\s|<!--[\s\S]*?-->)*$/i.test(xml)) {
    throw new Error('Unexpected RSS response');
  }

  return Array.from(xml.matchAll(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi), ([item]) => {
    const url = articleUrl(field(item, 'link'));
    const title = field(item, 'title');
    const date = Date.parse(field(item, feed.type === 'official' ? 'gdacs:datemodified' : 'pubDate') || field(item, 'pubDate'));
    if (!title || !url || !Number.isFinite(date)) return null;

    return {
      title, date, url, source: feed.name, type: feed.type,
      description: field(item, 'description').slice(0, 450),
      alert: field(item, 'gdacs:alertlevel').toLowerCase(),
      location: field(item, 'gdacs:country'),
      event: field(item, 'gdacs:eventtype'),
    };
  }).filter(Boolean);
}

function words(title) {
  return new Set(normalize(title).split(' ').filter((word) => word.length > 3 && !stopwords.has(word))
    .map((word) => word.length > 4 ? word.replace(/s$/, '') : word));
}

function sharesHeadline(report, other, minimum = 0.45) {
  let shared = 0;
  for (const word of report.words) if (other.words.has(word)) shared++;
  const similarity = shared / Math.min(report.words.size, other.words.size);
  return shared >= 3 && similarity >= minimum;
}

function newsStories(articles) {
  const reports = articles.map((article) => ({
    ...article,
    words: words(article.title),
    rules: rules.filter((rule) => rule.pattern.test(article.title)),
    tentative: tentative.test(article.title),
  }));
  const comparable = reports.filter((report) => report.rules.length && !report.tentative);

  return reports.map((article) => {
    const sources = new Map([[article.source, article]]);
    if (article.rules.length && !article.tentative) {
      for (const other of comparable) {
        if (sources.has(other.source) || other.url === article.url || !sharesHeadline(article, other)) continue;
        if (article.rules.some((rule) => other.rules.includes(rule))) sources.set(other.source, other);
      }
    }
    const support = [...sources.values()];
    const topics = new Set(article.rules.flatMap((rule) => rule.topics));
    if (article.type === 'economy') topics.add('economy');
    if (article.type === 'ai') {
      topics.add('ai');
      topics.add('technology');
    }
    for (const [topic, pattern] of Object.entries(topicSignals)) {
      if (pattern.test(article.title)) topics.add(topic);
    }
    const score = Math.max(16, ...article.rules.map((rule) => rule.weight)) + (sources.size - 1) * 8;
    const headlines = support.map((report) => report.title).join(' ');
    const headlineCountries = countryCodesIn(headlines);
    return {
      title: article.title,
      date: article.date,
      topics: [...topics],
      score: Math.min(article.tentative ? DEVELOPING_SCORE - 1 : 100, score),
      countryCodes: headlineCountries.length ? headlineCountries
        : countryCodesIn(support.map((report) => report.description).join(' ')),
      sources: support.map(({ source, url }) => ({ source, url })),
    };
  });
}

function officialStories(alerts) {
  const scores = { green: 18, orange: 59, red: 100 };
  return alerts.filter((article) => Object.hasOwn(scores, article.alert)).map((article) => ({
    title: article.title,
    description: article.description,
    date: article.date,
    topics: ['disasters'],
    score: scores[article.alert],
    countryCodes: countryCodesIn(article.location || article.title),
    sources: [{ source: article.source, url: article.url }],
  }));
}

export function makeSnapshot(results, now = Date.now()) {
  const available = results.filter((result) => Array.isArray(result.articles));
  const articles = available.flatMap((result) => result.articles)
    .filter((article) => article.date >= now - STORY_WINDOW && article.date <= now + 2 * 60_000);
  const publisherArticles = articles.filter((article) => article.type !== 'official');
  const coverage = (type) => new Set(available.filter(({ feed }) => feed.type === type).map(({ feed }) => feed.name)).size;
  return {
    checked: now,
    processedArticles: new Set(publisherArticles.map((article) => article.url)).size,
    coverage: {
      available: available.length, general: coverage('general'), economy: coverage('economy'),
      ai: coverage('ai') > 0, official: coverage('official') > 0,
    },
    stories: [
      ...newsStories(publisherArticles),
      ...officialStories(articles.filter((article) => article.type === 'official')),
    ],
  };
}

function dataIssue(snapshot, now) {
  if (!snapshot) return 'feeds';
  if (now - snapshot.checked > MAX_SNAPSHOT_AGE) return 'stale';
  if (snapshot.coverage.available === 0) return 'feeds';
}

function compareStories(a, b) {
  return b.score - a.score || b.date - a.date;
}

export function selectHeadline(snapshot, scope, now = Date.now()) {
  const reason = dataIssue(snapshot, now);
  if (reason) return { state: 'unavailable', reason };
  const candidates = snapshot.stories.filter((story) => {
    if (story.date < now - STORY_WINDOW) return false;
    if (scope.kind === 'topic') return story.topics.includes(scope.slug);
    if (scope.kind === 'country') return story.countryCodes.includes(scope.code);
    return true;
  });
  const story = candidates.sort(compareStories)[0];
  const score = story?.score ?? 0;
  if (score >= BIG_NEWS_SCORE) return { state: 'story', zone: 'red', score, story };

  const { general, economy, official, ai } = snapshot.coverage;
  const ready = scope.slug === 'economy' ? economy >= 2
    : scope.slug === 'disasters' ? general >= 2 || official
    : scope.slug === 'ai' ? general >= 2 || ai
    : general >= 2;
  if (!ready || (scope.kind === 'country' && !story)) {
    return { state: 'unavailable', reason: 'coverage' };
  }
  return { state: 'quiet', zone: score >= DEVELOPING_SCORE ? 'amber' : 'green', score };
}

export function selectWide(snapshot, now = Date.now()) {
  const reason = dataIssue(snapshot, now);
  if (reason) return { state: 'unavailable', reason, stories: [] };
  const candidates = snapshot.stories.filter((story) =>
    story.score >= BIG_NEWS_SCORE && story.date >= now - STORY_WINDOW && story.countryCodes.length
  ).sort(compareStories);
  const events = [];

  for (const story of candidates) {
    const report = { ...story, words: words(story.title) };
    const matching = events.find((event) =>
      event.sources.some(({ url }) => story.sources.some((source) => source.url === url))
      || (event.countryCodes.some((code) => story.countryCodes.includes(code)) && sharesHeadline(report, event, 0.65))
    );
    if (!matching) {
      events.push(report);
      continue;
    }
    matching.countryCodes = [...new Set([...matching.countryCodes, ...story.countryCodes])];
    const sources = new Map(matching.sources.map((source) => [source.source, source]));
    for (const source of story.sources) if (!sources.has(source.source)) sources.set(source.source, source);
    matching.sources = [...sources.values()];
  }

  if (events.length) return { state: 'story', zone: 'red', stories: events };
  if (snapshot.coverage.general >= 2) return { state: 'quiet', zone: 'green', stories: [] };
  return { state: 'unavailable', reason: 'coverage', stories: [] };
}

export function createNewsService(fetchFeed = fetch, { waitForRefresh = false } = {}) {
  let latest;
  let refresh;
  let nextCheck = 0;

  return function getSnapshot() {
    if (!refresh && Date.now() >= nextCheck) {
      refresh = Promise.all(feeds.map(async (feed) => {
        try {
          const response = await fetchFeed(feed.url, {
            headers: { accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8' },
            signal: AbortSignal.timeout(4_000),
          });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const articles = parseFeed(await response.text(), feed);
          return { feed, articles };
        } catch (error) {
          console.warn('[feeds] ' + new URL(feed.url).host + ' ' + new URL(feed.url).pathname + ': ' + error.message);
          return { feed };
        }
      })).then((results) => {
        latest = makeSnapshot(results);
        nextCheck = latest.checked + (results.every((result) => result.articles) ? FRESH_FOR : 60_000);
        return latest;
      }).finally(() => { refresh = undefined; });
    }

    if (waitForRefresh && refresh) return refresh;
    return latest && Date.now() - latest.checked <= MAX_SNAPSHOT_AGE ? latest : refresh ?? latest;
  };
}
