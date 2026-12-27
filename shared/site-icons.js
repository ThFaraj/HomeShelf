// Logos for sites whose own icon is missing or only 16 pixels wide.
const FILES = {
  'ebay.com': 'ebay', 'alibaba.com': 'alibaba', 'taobao.com': 'taobao',
  'console.aws.amazon.com': 'aws', 'signin.aws.amazon.com': 'aws', 'console.firebase.google.com': 'firebase',
};
// Google serves these from one address, so the path tells them apart.
const GOOGLE_DOCS = { forms: 'gforms', document: 'gdocument', spreadsheets: 'gspreadsheet', presentation: 'gpresentation' };
/** Address of the bundled logo for this host or a parent domain of it, or ''. */
export function bundledIcon({ hostname, pathname }) {
  const doc = hostname === 'docs.google.com' && GOOGLE_DOCS[pathname.split('/')[1]];
  if (doc) return chrome.runtime.getURL(`icons/sites/${doc}.png`);
  for (let h = hostname; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) {
    if (Object.hasOwn(FILES, h)) return chrome.runtime.getURL(`icons/sites/${FILES[h]}.png`);
  }
  return '';
}
