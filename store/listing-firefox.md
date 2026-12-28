# Firefox Add-ons listing (addons.mozilla.org)

Upload `home-cove-<version>-firefox.zip`, for desktop Firefox only.

## Name
Home Cove

## Summary
A cozy home for your favorite sites: a start page and sidebar with shortcuts, widgets, and docked websites. No account needed.

## Description
Open a new tab and everything is already there: your sites, your day, and your tools.

Most start pages stop at shortcuts. Home Cove adds a full sidebar, so you can take a note, translate a sentence, or keep a website open beside your page without switching tabs.

🔒 PRIVATE BY DESIGN
• Home Cove doesn't track you. No ads, no analytics, no account.
• Your shortcuts, notes, tasks and settings stay on your computer, in your browser. Home Cove has no servers, and the developer never receives or stores your data.
• Features that need the internet, such as weather, currency, site icons, translation, search, Gmail and the sites you dock, contact those services directly. They receive only what the feature needs, and their own privacy policies apply.
• Want a copy of your data? Export a backup whenever you like.
• Home Cove is free and open source under the GPL v3 license, so anyone can check exactly what it does. The code is on GitHub: https://github.com/ThFaraj/home-cove

WHAT'S NEW IN 2.1
• Number keys: choose which shortcut each number from 1 to 9 opens
• Quick filter: matching shortcuts appear as you type
• More cell colors: 16 to pick from, or any color you like
• Six new calm background scenes, for twelve in total, with adjustable cell opacity
• Fill your cells from your browser's bookmarks
• Put the sidebar on the left or the right, or turn it off on your start page

WHAT MAKES HOME COVE DIFFERENT

★ Websites in your sidebar
Dock the sites you check all day and open them with one click. Each has its own back, forward, reload, zoom, mute, and mobile or desktop view.

★ Shortcuts that sort into cells
Start with six color-coded cells, then add, rename or remove as many as you like. Prefer no cells? Switch to a plain grid with one click, and switch back whenever you want.

★ The same sidebar on other websites
Open Home Cove from the toolbar or with Alt+Shift+P. Your notes, tasks and docked sites come with you.

13 TOOLS IN THE SIDEBAR
Bookmarks, downloads, history, notes, translate, windows and tabs, reading list, mail, contacts, calendar, tasks, feeds, and saved sessions.

14 WIDGETS FOR YOUR START PAGE
Weather, currency, clock, calendar, tasks, mail, notes, bookmarks, reading list, history, top sites, downloads, feeds, and webpage.

MAKE IT YOURS
• Choose a calm built-in scene, a daily photo or your own picture as the background
• Give each cell its own color, from 16 choices or any color you like
• Put the sidebar on the left or the right, or turn it off on your start page
• Choose the accent color, icon size and layout
• Drag shortcuts, cells and sidebar buttons where you want them
• Add dividers to group your sidebar buttons
• Undo changes to shortcuts and widgets with Ctrl+Z
• Fill your cells from your browser's bookmarks, or import a bookmarks file

QUICK TO USE
• Start typing to find a shortcut, or search the web
• Choose a shortcut for each number from 1 to 9, then open it with one key

GOOD TO KNOW
• Home Cove replaces your new tab page. Searches use the search engine set in your browser.
• Firefox asks for your permission before you dock a new website.
• Some websites and most sign-in pages don't work inside a sidebar.
• The privacy policy lists every online service Home Cove uses and what it receives.

## Homepage and support site
https://github.com/ThFaraj/home-cove

## License
GNU General Public License v3.0

## Privacy policy
Paste the text of `privacy-policy.md`.

## Images (in `store/images`)
Screenshots, in this order: `1-start-page`, `2-web-panel`, `3-widgets`, `4-sidebar`, `5-make-it-yours`. They are the same pictures as in the Chrome listing; none of them shows a browser window or names Chrome.

## Add-on ID
`home-cove@home-cove.extension`, set in `store/firefox-manifest.py`. It can't change after the first upload.

## Data collection
The manifest declares these, and Firefox shows them when someone installs Home Cove. You make the final declaration, so read them against `privacy-policy.md` first.

| Type | What it covers |
|---|---|
| browsingActivity | Site addresses sent to get their icons. |
| locationInfo | The city used for weather. |
| websiteContent | Text sent for translation. |

## Permission reasons
| Permission | Reason |
|---|---|
| storage, unlimitedStorage | Keep the user's shortcuts, notes, tasks, settings and background image in the browser. |
| bookmarks | Shows and manages bookmarks in the Bookmarks panel and widget. |
| history | Shows and searches history in the History panel and widget. |
| downloads, downloads.open | List downloads and open a finished file when the user clicks it. |
| tabs, tabGroups | List open windows, tabs and groups in the Windows & Tabs panel, and save sessions. |
| topSites | Shows the Top Sites widget and suggests sites when adding a shortcut. |
| contextMenus | Adds the right-click items that save a page, link or selection to Home Cove. |
| declarativeNetRequestWithHostAccess | Lets a site the user docked load in the Home Cove frame by removing its framing and content-security headers, and requests its mobile version. Limited to sites the user approved, and only inside Home Cove. |
| scripting | Runs a small bundled script in docked sites for back, forward, reload, mute and the page title. It does nothing outside a Home Cove frame. |
| search | Sends searches from the start page to the browser's own search engine. |
| sessions | Lists recently closed tabs and restores them. |
| activeTab | Takes a thumbnail of the current page when the user picks "Add page to Start Page". |
| Host access: Open-Meteo | Weather and city search. |
| Host access: jsDelivr, currency-api.pages.dev | Exchange rates (data only). |
| Host access: MyMemory | Online translation when the browser has no translator for extensions. |
| Optional host access | Requested only when the user docks a website, connects Gmail or adds a feed. |

## Source code
The package holds the same readable code as the project. Nothing is minified or bundled.
