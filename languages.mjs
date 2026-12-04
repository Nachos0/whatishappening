import { countries, normalize, resolveScope, topics, wide, world } from './regions.mjs';

import { editorial } from './editorial.mjs';

const messages = {
  en: {
    locale: 'en-GB', name: 'English', site: 'What Is Happening', brand: 'what is happening',
    direction: 'ltr', language: 'Language', navigation: 'Main navigation',
    wide: 'Wide', world: 'World', browse: 'Browse', retry: 'Try again',
    browseAll: 'Browse countries and topics', directory: 'Countries & topics',
    scopeSearch: 'Country or topic', open: 'Open', topicHeading: 'Topics',
    countries: 'Countries & territories', bigNewsCountries: 'Countries with big news',
    originalText: 'Some text is shown in English',
    zones: { green: 'Quiet', amber: 'Developing', red: 'Big news' },
    topics: Object.fromEntries(topics.map(({ slug, label }) => [slug, label])),
  },
  ar: {
    locale: 'ar-IQ', name: 'العربية', site: 'ماذا يحدث', brand: 'ماذا يحدث',
    direction: 'rtl', language: 'اللغة', navigation: 'التنقل الرئيسي',
    wide: 'حول العالم', world: 'العالم', browse: 'تصفّح', retry: 'أعد المحاولة',
    browseAll: 'تصفّح البلدان والمواضيع', directory: 'البلدان والمواضيع',
    scopeSearch: 'بلد أو موضوع', open: 'افتح', topicHeading: 'المواضيع',
    countries: 'البلدان والأقاليم', bigNewsCountries: 'بلدان تشهد أحداثًا كبرى',
    originalText: 'بعض النص معروض بالإنجليزية',
    zones: { green: 'هادئ', amber: 'قيد التطوّر', red: 'خبر كبير' },
    topics: {
      politics: 'السياسة', economy: 'الاقتصاد', conflict: 'النزاعات', disasters: 'الكوارث',
      health: 'الصحة', technology: 'التكنولوجيا', science: 'العلوم', climate: 'المناخ',
      ai: 'الذكاء الاصطناعي', energy: 'الطاقة', education: 'التعليم', transport: 'النقل', law: 'القانون',
    },
  },
  fr: {
    locale: 'fr', name: 'Français', site: 'Que se passe-t-il ?', brand: 'que se passe-t-il ?',
    direction: 'ltr', language: 'Langue', navigation: 'Navigation principale',
    wide: 'Panorama', world: 'Monde', browse: 'Parcourir', retry: 'Réessayer',
    browseAll: 'Parcourir les pays et les sujets', directory: 'Pays et sujets',
    scopeSearch: 'Pays ou sujet', open: 'Ouvrir', topicHeading: 'Sujets',
    countries: 'Pays et territoires', bigNewsCountries: 'Pays à la une',
    originalText: 'Une partie du texte est affichée en anglais',
    zones: { green: 'Calme', amber: 'En cours', red: 'Actualité majeure' },
    topics: {
      politics: 'Politique', economy: 'Économie', conflict: 'Conflits', disasters: 'Catastrophes',
      health: 'Santé', technology: 'Technologie', science: 'Sciences', climate: 'Climat',
      ai: 'Intelligence artificielle', energy: 'Énergie', education: 'Éducation', transport: 'Transports', law: 'Droit',
    },
  },
  es: {
    locale: 'es', name: 'Español', site: 'Qué está pasando', brand: 'qué está pasando',
    direction: 'ltr', language: 'Idioma', navigation: 'Navegación principal',
    wide: 'Panorama', world: 'Mundo', browse: 'Explorar', retry: 'Volver a intentar',
    browseAll: 'Explorar países y temas', directory: 'Países y temas',
    scopeSearch: 'País o tema', open: 'Abrir', topicHeading: 'Temas',
    countries: 'Países y territorios', bigNewsCountries: 'Países con noticias importantes',
    originalText: 'Parte del texto se muestra en inglés',
    zones: { green: 'Tranquilo', amber: 'En desarrollo', red: 'Noticia importante' },
    topics: {
      politics: 'Política', economy: 'Economía', conflict: 'Conflictos', disasters: 'Desastres',
      health: 'Salud', technology: 'Tecnología', science: 'Ciencia', climate: 'Clima',
      ai: 'Inteligencia artificial', energy: 'Energía', education: 'Educación', transport: 'Transporte', law: 'Derecho',
    },
  },
};

const timeZone = process.env.NEWS_TIME_ZONE || 'Asia/Baghdad';
export const languages = Object.entries(messages).map(([code, text]) => {
  const regionNames = new Intl.DisplayNames(text.locale, { type: 'region' });
  const countryLabels = new Map(countries.map(({ code }) => [code, regionNames.of(code)]));
  const compare = new Intl.Collator(text.locale).compare;
  const directoryCountries = [...countries].sort((a, b) => compare(countryLabels.get(a.code), countryLabels.get(b.code)));
  const labels = new Map([
    [normalize(text.world), world], [normalize(text.wide), wide],
    ...topics.map((topic) => [normalize(text.topics[topic.slug]), topic]),
    ...countries.map((country) => [normalize(countryLabels.get(country.code)), country]),
  ]);
  const clock = new Intl.DateTimeFormat(text.locale, {
    timeZone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset',
  });
  return { ...text, code, copy: editorial[code], countryLabels, directoryCountries, labels, clock };
});
const languagesByCode = new Map(languages.map((language) => [language.code, language]));

function browserLanguage(header) {
  return String(header ?? '').split(',').map((entry) => {
    const [tag, ...parameters] = entry.trim().split(';');
    const quality = parameters.find((parameter) => /^\s*q\s*=/i.test(parameter));
    const weight = quality ? Number(quality.split('=')[1]) : 1;
    const language = languagesByCode.get(tag.trim().toLowerCase().split('-')[0]);
    return { language, weight };
  }).filter(({ language, weight }) => language && weight > 0 && weight <= 1)
    .sort((a, b) => b.weight - a.weight)[0]?.language;
}

export function splitLanguage(path) {
  const match = /^\/([^/]+)(\/.+)$/.exec(path);
  if (match && languagesByCode.has(match[1])) return { code: match[1], path: match[2] };
  return { path };
}

export function localizedPath(code, path) {
  return '/' + code + (path === '/' ? '/world' : path);
}

export function chooseLanguage(url, headers, code) {
  const requested = languagesByCode.get(url.searchParams.get('lang'));
  const saved = /(?:^|;\s*)wih_language=(\w+)(?:;|$)/.exec(headers.cookie ?? '')?.[1];
  const language = languagesByCode.get(code) ?? requested ?? languagesByCode.get(saved)
    ?? browserLanguage(headers['accept-language']) ?? languages[0];
  return { language, remember: requested === language && language.code !== saved };
}

export function scopeLabel(scope, language) {
  if (scope.kind === 'country') return language.countryLabels.get(scope.code);
  if (scope.kind === 'topic') return language.topics[scope.slug];
  return language[scope.kind];
}

export function findScope(value, language) {
  return resolveScope(value) ?? language.labels.get(normalize(value));
}
