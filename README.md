# HomeShelf

**A cozy home for your favorite sites.**

A start page and side panel for Chrome, Brave (including Brave Origin) and Firefox, with an early version for [Ladybird](#install-in-ladybird).

## What's new in 2.1.6

- **Fixed**: the date button next to *Add a task* now shows its calendar icon in Firefox and Ladybird. It was blank.

## What's new in 2.1.5

- **New name**: the extension is now called HomeShelf. Your shortcuts, notes and settings stay when you update.
- **One codebase**: the Chrome, Firefox and Ladybird packages are now built from the same code.
- **Fixed**: with Gmail connected, being signed out of Google no longer opens a password box over the page.

## What's new in 2.1.3

- **Your own number keys**: choose which shortcut each number from `1` to `9` opens, wherever it sits on the page. Right-click a shortcut → *Number key…*, or set all nine in settings → *Choose number keys…*. Numbers do nothing until you assign them.
- **Firefox**: HomeShelf now runs in Firefox 148 and later. See [Install in Firefox](#install-in-firefox).

## What's new in 2.1.0

- **More cell colors**: 16 colors to pick from, plus a custom picker for any color.
- **New backgrounds**: six new calm scenes, for twelve in total. Cells are now slightly see-through over a background, and **Cell opacity** adjusts how much.
- **Fill cells from bookmarks**: bring in your browser's bookmarks and have them sorted into your cells. Sites you already have are skipped.
- **Quick filter**: matching shortcuts appear as you type in the search field. Press the down arrow, then Enter, to open one.
- **Number keys**: open shortcuts with `1` to `9`.
- **Side panel, your way**: put it on the left or the right, or choose **None** for a start page without it.

Downloads and notes for each version are under [Releases](https://github.com/ThFaraj/HomeShelf/releases).

## Install in Chrome

1. Get the folder: on the GitHub page, click **Code → Download ZIP** and unzip it, or run `git clone`. Keep it somewhere permanent (for example `~/chrome-extensions/HomeShelf`). Chrome loads it from there, so don't delete it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `HomeShelf` folder.
4. Open a new tab. When Chrome asks whether to keep the new page, click **Keep it**.
5. Pin the HomeShelf icon (puzzle-piece menu → pin) so the side panel is one click away.

### Install in Brave or Brave Origin

The same folder works in both browsers, so there is nothing separate to download. Follow the steps above, using `brave://extensions`.

- Each browser keeps its own shortcuts and notes. To copy yours, use **Export backup** in one and **Restore backup…** in the other. Later changes don't sync.
- If Brave's own page still opens in new tabs, open Brave's settings and search for **New tab page shows**.
- Brave has its own sidebar. If you see two, open Brave's settings, search for **Show Sidebar** and choose **Never**.
- Brave has no built-in translator for extensions, so the Translate panel sends text to the online service (MyMemory).

### Install in Firefox

Firefox needs its own package, `HomeShelf-<version>-firefox.zip`. Download it from [Releases](https://github.com/ThFaraj/HomeShelf/releases), or run `store/build.sh` to make it in the `store` folder.

Firefox only keeps add-ons that Mozilla has signed. To try the package without that, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick the zip. It is removed when Firefox closes, so export a backup first.

What is different in Firefox:

- The panel opens in Firefox's sidebar, from the toolbar icon or `Alt+Shift+P`.
- **Reading List** is HomeShelf's own list, because Firefox has none. It is included in backups.
- History and bookmarks show a letter for sites whose icon Firefox doesn't share with extensions.
- Translate uses the online service (MyMemory) when Firefox has no translator for extensions.
- There is no button to open Firefox's own history window.

### Install in Ladybird

Ladybird's extension support is new, so this is an early version, tried on Ladybird 2026.52.1 on Linux.

1. Download the zip whose name ends in `-ladybird` from [Releases](https://github.com/ThFaraj/HomeShelf/releases), or run `store/build.sh` to make it. Don't unzip it.
2. The package isn't signed by Mozilla, so turn on **Allow unsigned extensions** in Ladybird's Advanced settings. This turns off a safety check for all extensions.
3. Open `about:extensions`, install the zip from there, then open a new tab.

The notes for Firefox above apply here too. These don't work yet, because Ladybird 2026.52.1 lacks the extension features for them:

- Adding, editing or deleting bookmarks, and deleting history
- Pausing, opening or deleting downloads
- Opening websites in the sidebar if they block being embedded

Top Sites is worked out from your history. The Ladybird package is the Firefox one with the files in the `ladybird` folder on top. When you change `shared/browser.js` or `shared/frames.js`, make the same change in the copies there.

### After changing or updating the files

In Chrome or Brave, open `chrome://extensions`, press the reload button on HomeShelf, then open a new tab. Your shortcuts and settings stay.

In Firefox or Ladybird, run `store/build.sh` again and load the new zip the same way as before.

## Choose your layout

The Home group starts with six cells: AI, Learn, Code, Work & mail, Science and Everyday. Change them in settings (gear) → **Cells**:

- **More or fewer cells**: press **+** or **−** next to *Number of cells*. When you remove a cell this way, its shortcuts move to the one before it.
- **No cells**: choose **Plain grid** to spread your sites over the whole page. Choose **Cells** to bring your cells back as they were.
- **Rename, recolor or move**: double-click a cell's name, use its **⋯** menu, or drag it by its name. *Change color* has 16 colors and a custom one.

Each group has its own layout. If a group has no cells yet, right-click the page → **Organize into cells** to sort it. Press `Ctrl+Z` to undo any of these.

## Back up your data and get it back

This folder holds only the extension. Your shortcuts, cells, notes, tasks and sidebar are stored in the browser, so save them separately:

- **Save**: settings (gear) → **Export backup**. Keep the file somewhere safe; it holds your personal data.
- **Get it back**: install HomeShelf as above, then settings → **Restore backup…** and pick the file. This replaces what is there. The browser may ask again for access to the sites in your sidebar.

## Optional

In Chrome and Brave:

- Remove Chrome's strip at the bottom of the page (extension name and *Customize Chrome*): right-click the strip → **Hide footer on new tab page**. Chrome adds it, so HomeShelf can't turn it off for you. To bring it back: *Customize Chrome* → **Footer** → **Show footer on new tab page**.
- Put the side panel on the left: **Chrome Settings → Appearance → Side panel → Show on left**.
- Make it your home page too: **Settings → On startup → Open the New Tab page**, and **Settings → Appearance → Show home button → New Tab page**.
- Change the panel shortcut (default `Alt+Shift+P`) at `chrome://extensions/shortcuts`.

In Firefox:

- Change the panel shortcut (default `Alt+Shift+P`): HomeShelf settings (gear) → **Panel** → **Shortcut…**.

## Start page

- **Groups**: click to switch, double-click to rename, drag to reorder, right-click for more. `+` adds a group or a widgets-only dashboard.
- **Navigation bar**: Bookmarks, History, Notes, Calendar and Mail open as full pages.
- **Shortcuts**: use *Add*, drag or paste a link, or right-click any page → *Add page to Start Page*. Give one a nickname to open it from the search field.
- **Folders**: right-click the page → *New folder*. Drop shortcuts on a folder to put them in.
- **Cells**: right-click the page → *Organize into cells* to sort a group into named categories side by side. Drag shortcuts between cells and drag a cell's title to move it. Cells share the screen equally and icons use the size you choose in settings, shrinking when there are too many to fit.
- **Widgets**: Weather, Currency, Clock, Calendar, Tasks, Mail, Notes, Bookmarks, Reading List, History, Top Sites, Downloads, Feeds, Webpage.
- **Undo**: `Ctrl+Z` undoes changes to shortcuts, cells, groups and widgets.
- **Search**: uses the search engine set in your browser. Type a web address to open it directly.
- **Quick filter**: matching shortcuts appear under the search field as you type. Press the down arrow and Enter to open one; Enter alone searches the web.
- **Keyboard**: after clicking the page, press `1` to `9` to open a shortcut, or any letter to start searching. You choose which shortcut each number opens: right-click it → *Number key…*, or settings → *Choose number keys…*. The number stays with the shortcut when you move it and works from every group. Settings can hide the numbers or turn the keys off.
- **Background**: black, a color, twelve built-in scenes, a daily photo, or your own picture.

## Importing bookmarks

Settings → *Import a bookmarks file…* and choose an exported bookmarks file, or the `Bookmarks` file from a Chromium-based browser's profile folder. Pick the folders you want. They can become new groups, new cells in the open group, or be sorted into its cells by type of site.

To use the bookmarks already in your browser, choose *Import a Chrome bookmarks folder…* (named after your browser), or *Fill cells from bookmarks…* under **Cells**. Sites the group already has are skipped, and *Undo* takes an import back.

## Sidebar

Choose where it goes in settings (gear) → **Side panel**: **Left**, **Right** or **None**. With None, the start page has no bar; `F4` still opens the panel when you want it.

The bar holds Bookmarks, Downloads, History, Notes, Translate, Windows & Tabs, Reading List, Mail, Contacts, Calendar, Tasks, Feeds, Sessions and any websites you add.

- Click a button to open its panel, click again to close it. `F4` shows or hides the panel.
- **Remove a button**: right-click it → *Remove from sidebar*. For a website, choose *Remove site*.
- **Add websites**: press `+`, tick as many as you like (your start page sites are listed) or type addresses separated by spaces, then *Add*.
- **Bring something back**: press `+` and pick it under *Removed buttons*, or open *Removed sites…*.
- **Change several at once**: *Customize sidebar* (sliders icon at the bottom) has a switch for every button, and *Reset to default*.
- Drag buttons to reorder them.
- **Dividers**: right-click a button → *Add divider above*, or use *Add divider* in *Customize sidebar*. Drag a divider to move it; right-click it to remove it.
- Each website has back, forward, reload, mobile/desktop view, zoom, mute and periodic reload.
- On other websites the same panel opens in the browser's side panel, from the toolbar icon or `Alt+Shift+P`.

Some sites and most sign-in pages won't work inside the sidebar. To show a site there, HomeShelf removes the framing and content-security headers it sends, only for that site and only inside HomeShelf.

## Data sources

- Weather: Open-Meteo (no account needed)
- Currency: fawazahmed0 exchange-api (no account needed)
- Mail: Gmail's own unread feed, using the account you're signed in to
- Daily background: picsum.photos (Unsplash photos)
- Site logos: a few are bundled in `icons/sites`; the rest come from Google's favicon service by default, then from the site itself; switch to "Chrome only" (or your browser's name) in settings for fully private icons.

Everything you set up is stored locally in the browser. Use *Export backup* to keep a copy.

## License

HomeShelf is free software under the [GNU General Public License v3.0](LICENSE). Website names and logos shown in the icons and screenshots belong to their owners and aren't covered by this license.
