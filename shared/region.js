// First-run defaults that follow the browser's own time zone and languages.
export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** Places where the weekend is Friday and Saturday and Hijri dates are in everyday use. */
export const hijriRegion = /^(Asia\/(Riyadh|Kuwait|Qatar|Bahrain|Muscat|Aden)|Africa\/Cairo)$/.test(timeZone);

/** City the time zone is named after, e.g. "New York", or '' for zones such as UTC. */
export const zoneCity = /^(?!Etc\/)[^/]+\/.+/.test(timeZone) ? timeZone.split('/').pop().replace(/_/g, ' ') : '';

/** The language to translate English into: the first other language set in the browser. */
export function otherLanguage(codes) {
  const mine = (navigator.languages || []).map((l) => l.split('-')[0]).find((l) => l !== 'en' && codes.includes(l));
  return mine || (hijriRegion ? 'ar' : 'es');
}
