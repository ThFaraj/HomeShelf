# HomeShelf guide

How to set up and use HomeShelf. To install it, see the [README](README.md#install).

- [Choose your layout](#choose-your-layout)
- [Start page](#start-page)
- [Sidebar](#sidebar)
- [Importing bookmarks](#importing-bookmarks)
- [Back up your data and get it back](#back-up-your-data-and-get-it-back)
- [Browser settings](#browser-settings)
- [After changing or updating the files](#after-changing-or-updating-the-files)

## Choose your layout

The Home group starts with six cells: AI, Learn, Code, Work & mail, Science and Everyday. Change them in settings (gear) → **Cells**:

- **More or fewer cells**: press **+** or **−** next to *Number of cells*. When you remove a cell this way, its shortcuts move to the one before it.
- **No cells**: choose **Plain grid** to spread your sites over the whole page. Choose **Cells** to bring your cells back as they were.
- **Rename, recolor or move**: double-click a cell's name, use its **⋯** menu, or drag it by its name. *Change color* has 16 colors and a custom one.

Each group has its own layout. If a group has no cells yet, right-click the page → **Organize into cells** to sort it. Press `Ctrl+Z` to undo any of these.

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

## Importing bookmarks

Settings → *Import a bookmarks file…* and choose an exported bookmarks file, or the `Bookmarks` file from a Chromium-based browser's profile folder. Pick the folders you want. They can become new groups, new cells in the open group, or be sorted into its cells by type of site.

To use the bookmarks already in your browser, choose *Import a Chrome bookmarks folder…* (named after your browser), or *Fill cells from bookmarks…* under **Cells**. Sites the group already has are skipped, and *Undo* takes an import back.

## Back up your data and get it back

The HomeShelf folder holds only the extension. Your shortcuts, cells, notes, tasks and sidebar are stored in the browser, so save them separately:

- **Save**: settings (gear) → **Export backup**. Keep the file somewhere safe; it holds your personal data.
- **Get it back**: [install HomeShelf](README.md#install), then settings → **Restore backup…** and pick the file. This replaces what is there. The browser may ask again for access to the sites in your sidebar.

## Browser settings

In Chrome and Brave:

- Remove Chrome's strip at the bottom of the page (extension name and *Customize Chrome*): right-click the strip → **Hide footer on new tab page**. Chrome adds it, so HomeShelf can't turn it off for you. To bring it back: *Customize Chrome* → **Footer** → **Show footer on new tab page**.
- Put the side panel on the left: **Chrome Settings → Appearance → Side panel → Show on left**.
- Make it your home page too: **Settings → On startup → Open the New Tab page**, and **Settings → Appearance → Show home button → New Tab page**.
- Change the panel shortcut (default `Alt+Shift+P`) at `chrome://extensions/shortcuts`.

In Firefox:

- Change the panel shortcut (default `Alt+Shift+P`): HomeShelf settings (gear) → **Panel** → **Shortcut…**.

## After changing or updating the files

In Chrome or Brave, open `chrome://extensions`, press the reload button on HomeShelf, then open a new tab. Your shortcuts and settings stay.

In Firefox or Ladybird, run `store/build.sh` again and load the new zip the same way as before.
