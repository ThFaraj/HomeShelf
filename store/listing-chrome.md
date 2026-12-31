# Chrome Web Store listing

## Name
HomeShelf

## Summary (132 characters at most)
A cozy home for your favorite sites: a start page and sidebar with shortcuts, widgets, and docked websites. No account needed.

## Description
Open a new tab and everything is already there: your sites, your day, and your tools.

Most start pages stop at shortcuts. HomeShelf adds a full sidebar, so you can take a note, translate a sentence, or keep a website open beside your page without switching tabs.

YOUR DATA AND PRIVACY
• Your shortcuts, notes, tasks and settings are saved in your browser.
• No account, no ads, no analytics. HomeShelf has no servers, and the developer never receives your data.
• Free and open source under the GPL v3.0 license: https://github.com/ThFaraj/HomeShelf

HEADS UP: WHAT GOES ONLINE
These are on by default:
• Site icons come from Google, which receives the addresses of the sites whose icons are shown. A site itself may also be asked for its icon.
• Weather comes from Open-Meteo, using a city based on your time zone until you choose one.
• Currency rates are downloaded from a free exchange rate service.

Want it more private? Set site icons to "Chrome only" in settings, and remove the weather and currency widgets.

Other features go online only when you use or add them: search, online translation, the daily photo, Gmail, feeds, and websites you open in HomeShelf. The privacy policy lists each service and what it receives.

WHAT MAKES HOMESHELF DIFFERENT

Websites in your sidebar
Dock the sites you check all day and open them with one click. Each has its own back, forward, reload, zoom, mute, and mobile or desktop view.

Shortcuts that sort into cells
Start with six color-coded cells, then add, rename or remove as many as you like. Prefer no cells? Switch to a plain grid.

The same sidebar on other websites
Open HomeShelf from the toolbar or with Alt+Shift+P. Your notes, tasks and docked sites come with you.

13 TOOLS IN THE SIDEBAR
Bookmarks, downloads, history, notes, translate, windows and tabs, reading list, mail, contacts, calendar, tasks, feeds, and saved sessions.

14 WIDGETS FOR YOUR START PAGE
Weather, currency, clock, calendar, tasks, mail, notes, bookmarks, reading list, history, top sites, downloads, feeds, and webpage.

MAKE IT YOURS
• Choose a built-in scene, a daily photo or your own picture as the background
• Pick cell colors, an accent color, icon size and layout
• Put the sidebar on the left or the right, or turn it off on your start page
• Fill your cells from your browser's bookmarks, or import a bookmarks file
• Start typing to find a shortcut, or assign keys 1 to 9 to your favorites
• Undo changes to shortcuts and widgets with Ctrl+Z
• Export a backup whenever you like

GOOD TO KNOW
• HomeShelf replaces your new tab page. Searches use the search engine set in your browser.
• It asks for access to bookmarks, history, downloads and tabs so it can show them to you in the sidebar and widgets.
• Chrome asks for your permission before you dock a new website.
• Some websites and most sign-in pages don't work inside a sidebar.

## Category
Productivity > Workflow & Planning (check the names offered in the dashboard)

## Language
English

## Images (in `store/images`)
Screenshots, in this order: `1-start-page`, `2-web-panel`, `3-widgets`, `4-sidebar`, `5-make-it-yours`.
Small promo tile: `promo-small-440x280`. Marquee: `promo-marquee-1400x560`. Store icon: `icons/icon128.png`.

# Privacy tab

## Single purpose
HomeShelf replaces the new tab page with a personal start page, and provides the same shortcuts, notes and tools in a side panel.

## Permission reasons
| Permission | Reason |
|---|---|
| sidePanel | Shows the HomeShelf sidebar next to websites. |
| storage, unlimitedStorage | Keep the user's shortcuts, notes, tasks, settings and background image in the browser. |
| bookmarks | Shows and manages bookmarks in the Bookmarks panel and widget. |
| history | Shows and searches history in the History panel and widget. |
| downloads, downloads.open | List downloads and open a finished file when the user clicks it. |
| readingList | Shows the reading list and adds pages to it. |
| tabs, tabGroups | List open windows, tabs and groups in the Windows & Tabs panel, and save sessions. |
| topSites | Shows the Top Sites widget and suggests sites when adding a shortcut. |
| favicon | Shows site icons from the browser's own store. |
| contextMenus | Adds the right-click items that save a page, link or selection to HomeShelf. |
| declarativeNetRequestWithHostAccess | Lets a site the user docked load in the HomeShelf frame by removing its framing and content-security headers, and requests its mobile version. Limited to sites the user approved, and only inside HomeShelf. |
| scripting | Runs a small bundled script in docked sites for back, forward, reload, mute and the page title. It does nothing outside a HomeShelf frame. |
| search | Sends searches from the start page to the browser's own search engine. |
| sessions | Lists recently closed tabs and restores them. |
| activeTab | Takes a thumbnail of the current page when the user picks "Add page to Start Page". |
| Host access: Open-Meteo | Weather and city search. |
| Host access: jsDelivr, currency-api.pages.dev | Exchange rates (data only). |
| Host access: MyMemory | Online translation when Chrome's built-in translator isn't available. |
| Optional host access | Requested only when the user docks a website, connects Gmail or adds a feed. |

## Remote code
No. All code is in the package. Online services return data only.

## Data use
Suggested answers. You make the final declaration, so read them against `privacy-policy.md` first.
Data handled: web history, personal communications (only if Gmail is connected), website content, and location (the city chosen for weather).
Data is not sold, not used for anything unrelated to the features, and not used for credit decisions.
