import { initPanel } from '../panel/panel.js';

// ?view=<section> shows one section as a whole page (the start page uses it for Bookmarks, History and so on)
const section = new URLSearchParams(location.search).get('view');
initPanel(document.getElementById('panel'), section ? { host: 'full', section } : { host: 'side' });
