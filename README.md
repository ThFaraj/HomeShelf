# HomeShelf

**A cozy home for your favorite sites.**

A free and open source start page and sidebar for Chrome, Brave and Firefox, with an early version for [Ladybird](#install-in-ladybird). No account, no ads and no tracking.

**[Get it for Chrome and Brave](https://chromewebstore.google.com/detail/homeshelf/nbpdicbflkodamklpagkonnlnaipklnk)** · **[Get it for Firefox](https://addons.mozilla.org/firefox/addon/homeshelf/)** · [Guide](GUIDE.md) · [What's new](https://github.com/ThFaraj/HomeShelf/releases)

![The HomeShelf start page, with shortcuts sorted into colored cells and the sidebar on the left](store/images/1-start-page.png)

## What it does

- **Shortcuts**: sort your sites into colored cells, or use a plain grid. Fill them from the bookmarks you already have.
- **Sidebar**: notes, tasks, bookmarks, history, translate and more. It also opens on other websites.
- **Websites in the sidebar**: keep a site open beside your page. Some sites and most sign-in pages won't work there.
- **Widgets**: weather, calendar, tasks, notes, currency, feeds and others.
- **Quick to use**: type to find a shortcut, or press `1` to `9` to open the ones you choose.
- **Yours to change**: backgrounds, colors, icon sizes, and a sidebar on the left, the right or hidden.

The [guide](GUIDE.md) explains each part, and how to back up your data.

## Install

### Install in Chrome

Get it from the [Chrome Web Store](https://chromewebstore.google.com/detail/homeshelf/nbpdicbflkodamklpagkonnlnaipklnk). It updates by itself.

<details>
<summary>Install from the files instead</summary>

1. Get the folder: on the GitHub page, click **Code → Download ZIP** and unzip it, or run `git clone`. Keep it somewhere permanent (for example `~/chrome-extensions/HomeShelf`). Chrome loads it from there, so don't delete it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `HomeShelf` folder.
4. Open a new tab. When Chrome asks whether to keep the new page, click **Keep it**.
5. Pin the HomeShelf icon (puzzle-piece menu → pin) so the side panel is one click away.

</details>

### Install in Brave or Brave Origin

The [Chrome Web Store](https://chromewebstore.google.com/detail/homeshelf/nbpdicbflkodamklpagkonnlnaipklnk) version works in Brave too.

<details>
<summary>Install from the files, and Brave tips</summary>

The same folder works in both browsers, so there is nothing separate to download. Follow the steps for Chrome, using `brave://extensions`.

- Each browser keeps its own shortcuts and notes. To copy yours, use **Export backup** in one and **Restore backup…** in the other. Later changes don't sync.
- If Brave's own page still opens in new tabs, open Brave's settings and search for **New tab page shows**.
- Brave has its own sidebar. If you see two, open Brave's settings, search for **Show Sidebar** and choose **Never**.
- Brave has no built-in translator for extensions, so the Translate panel sends text to the online service (MyMemory).

</details>

### Install in Firefox

Get it from [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/homeshelf/). It needs Firefox 148 or later on a computer, and updates by itself.

<details>
<summary>What is different in Firefox, and installing from the files</summary>

What is different in Firefox:

- The panel opens in Firefox's sidebar, from the toolbar icon or `Alt+Shift+P`.
- **Reading List** is HomeShelf's own list, because Firefox has none. It is included in backups.
- History and bookmarks show a letter for sites whose icon Firefox doesn't share with extensions.
- Translate uses the online service (MyMemory) when Firefox has no translator for extensions.
- There is no button to open Firefox's own history window.

To try a package from [Releases](https://github.com/ThFaraj/HomeShelf/releases) or one you built with `store/build.sh`, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `HomeShelf-<version>-firefox.zip`. These packages aren't signed by Mozilla, so Firefox removes them when it closes. Export a backup first.

</details>

### Install in Ladybird

Ladybird's extension support is new, so this is an early version, tried on Ladybird 2026.52.1 on Linux.

<details>
<summary>Steps, and what does not work yet</summary>

1. Download the zip whose name ends in `-ladybird` from [Releases](https://github.com/ThFaraj/HomeShelf/releases), or run `store/build.sh` to make it. Don't unzip it.
2. The package isn't signed by Mozilla, so turn on **Allow unsigned extensions** in Ladybird's Advanced settings. This turns off a safety check for all extensions.
3. Open `about:extensions`, install the zip from there, then open a new tab.

The notes for Firefox above apply here too. These don't work yet, because Ladybird 2026.52.1 lacks the extension features for them:

- Adding, editing or deleting bookmarks, and deleting history
- Pausing, opening or deleting downloads
- Opening websites in the sidebar if they block being embedded

Top Sites is worked out from your history. The Ladybird package is the Firefox one with the files in the `ladybird` folder on top. When you change `shared/browser.js` or `shared/frames.js`, make the same change in the copies there.

</details>

## Privacy and data sources

Everything you set up is stored locally in the browser. HomeShelf has no server. These features get their data from other services:

- Weather: Open-Meteo (no account needed)
- Currency: fawazahmed0 exchange-api (no account needed)
- Mail: Gmail's own unread feed, using the account you're signed in to
- Daily background: picsum.photos (Unsplash photos)
- Site logos: a few are bundled in `icons/sites`; the rest come from Google's favicon service by default, then from the site itself; switch to "Chrome only" (or your browser's name) in settings for fully private icons.

See the [privacy policy](store/privacy-policy.md) for the details.

## License

HomeShelf is free software under the [GNU General Public License v3.0](LICENSE). Website names and logos shown in the icons and screenshots belong to their owners and aren't covered by this license.
