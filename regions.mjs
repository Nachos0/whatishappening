const regionCodes = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ');

const names = new Intl.DisplayNames('en', { type: 'region' });
const aliases = {
  AE: ['UAE', 'Emirates', 'Dubai', 'Abu Dhabi'],
  AU: ['Australian', 'Canberra', 'Sydney', 'Melbourne', 'Queensland', 'New South Wales'],
  BO: ['Bolivian'],
  BR: ['Brazilian', 'Brasilia'],
  CA: ['Canadian', 'Ottawa', 'Alberta', 'Toronto', 'Quebec', 'British Columbia'],
  CD: ['Democratic Republic of the Congo', 'DR Congo', 'DRC', 'Congo Kinshasa'],
  CG: ['Republic of the Congo', 'Congo Brazzaville'],
  CI: ['Ivory Coast'],
  CN: ['Chinese', 'Beijing', 'Shanghai'],
  CZ: ['Czech Republic', 'Czech'],
  DE: ['German'],
  EG: ['Egyptian'],
  FR: ['French', 'Paris'],
  GB: ['UK', 'Britain', 'Great Britain', 'British', 'England', 'Scotland', 'Wales', 'Northern Ireland'],
  IR: ['Iranian', 'Tehran'],
  IQ: ['Iraqi', 'Baghdad', 'Basra', 'Erbil', 'Mosul', 'العراق'],
  ID: ['Indonesian', 'Jakarta'],
  IN: ['Indian', 'New Delhi', 'Mumbai'],
  JP: ['Japanese', 'Tokyo', 'Osaka'],
  KE: ['Kenyan', 'Nairobi'],
  KR: ['Republic of Korea', 'South Korean', 'Seoul'],
  KP: ['DPRK', 'North Korean', 'Pyongyang'],
  MM: ['Burma', 'Burmese'],
  MX: ['Mexican', 'Mexico City'],
  NG: ['Nigerian', 'Abuja', 'Lagos'],
  NL: ['Holland', 'Dutch'],
  PS: ['Palestine', 'Palestinian', 'Gaza', 'West Bank'],
  PH: ['Filipino', 'Manila'],
  RU: ['Russian', 'Moscow', 'Kremlin'],
  SZ: ['Swaziland'],
  TR: ['Turkey', 'Turkish', 'Ankara'],
  TW: ['Taiwanese'],
  UA: ['Ukrainian', 'Kyiv'],
  US: ['USA', 'United States of America', 'U.S.', 'U.S.A.', 'American'],
  VA: ['Vatican'],
  VN: ['Viet Nam', 'Vietnamese'],
  ZA: ['South African', 'Pretoria', 'Cape Town', 'Johannesburg'],
};

const countriesBySlug = new Map();

export function normalize(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function slugify(value) {
  return normalize(value).replaceAll(' ', '-');
}

export const countries = regionCodes.map((code) => {
  const label = names.of(code);
  const slug = slugify(label);
  const alternatives = aliases[code] ?? [];
  const mentions = [label, ...alternatives].filter((name) => !['UK', 'UAE', 'DPRK', 'DRC', 'USA', 'U.S.', 'U.S.A.'].includes(name))
    .map(normalize);
  const country = { kind: 'country', code, label, slug, path: '/' + slug, mentions };
  for (const name of [code, label, ...alternatives]) countriesBySlug.set(slugify(name), country);
  return country;
}).sort((a, b) => a.label.localeCompare(b.label, 'en'));

export const world = { kind: 'world', label: 'World', path: '/' };
export const wide = { kind: 'wide', label: 'Wide', path: '/wide' };

export const topics = Object.entries({
  politics: 'Politics', economy: 'Economy', conflict: 'Conflict', disasters: 'Disasters',
  health: 'Health', technology: 'Technology', science: 'Science', climate: 'Climate',
  ai: 'AI', energy: 'Energy', education: 'Education', transport: 'Transport', law: 'Law',
}).map(([slug, label]) => ({ kind: 'topic', slug, label, path: '/' + slug }));

const topicsBySlug = new Map(topics.map((topic) => [topic.slug, topic]));
for (const [alias, topic] of Object.entries({
  business: 'economy', finance: 'economy', markets: 'economy', ecnomy: 'economy',
  tech: 'technology', war: 'conflict', environment: 'climate',
  'artificial-intelligence': 'ai', transportation: 'transport', justice: 'law',
})) topicsBySlug.set(alias, topicsBySlug.get(topic));

export function resolveScope(value) {
  const slug = slugify(value);
  if (slug === 'world') return world;
  if (slug === 'wide') return wide;
  return topicsBySlug.get(slug) ?? countriesBySlug.get(slug);
}

const abbreviations = {
  AE: /\bU\.?A\.?E\b/, CD: /\bDRC\b/, GB: /\bU\.?K\b/,
  KP: /\bDPRK\b/, US: /\b(?:U\.?S\.?A|U\.?S)\b/,
};

export function countryCodesIn(value) {
  const text = ' ' + normalize(value) + ' ';
  return countries.filter(({ code, mentions }) =>
    mentions.some((phrase) => text.includes(' ' + phrase + ' ')) || abbreviations[code]?.test(value)
  ).map(({ code }) => code);
}
