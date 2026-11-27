# WYSIWYG CSV

Live: https://punitvthakkar.github.io/wysiwygcsv/

Open a CSV file and see it as a clean, formatted table. Sort, filter, search, edit and save it, on a phone or a desktop. Nothing leaves the device.

Open `index.html` in a browser, or serve the folder over http(s) to get offline use and "Install app". Chrome and Edge can save straight back to the file you opened. Other browsers download a copy.

## What it does

- **Opening:** drop a file, choose one, paste cells from a spreadsheet, or start a blank table. It detects the separator (comma, semicolon, tab, pipe), the header row, UTF-8 or Windows-1252 text, and a byte-order mark. Parsing runs in a Web Worker with a progress bar.
- **Column types:** it detects text, number, date, yes/no, link and email from a sample of each column. It handles European numbers (`1.234,56`), currencies, percentages, `dd.mm.yyyy` and `mm/dd/yyyy`. Leading-zero codes such as ZIP codes stay text. Columns with a few repeating values get colored tags, and yes/no columns show ✓ and ✗.
- **Big files:** rows and columns are both virtualized. Only the visible cells exist in the page, and the header, row numbers and pinned first column use `position: sticky`. A 100,000-row file loads in under a second and scrolls at about 8 ms per frame.
- **Column sheet** (tap a header):
  - Sort.
  - Move, hide, insert or delete the column.
  - Rename it.
  - Change its type.
  - Stats with a histogram or top values, plus short notes such as empty counts, outliers or a likely ID column.
- **Formats:** they change only how values look. The saved file keeps what was written.
  - Numbers: grouping, decimals, money (EUR, USD, GBP, JPY, INR, CHF), percent or compact.
  - Dates: short, long, month or relative.
  - Text: letter case.
  - All columns: alignment and bold.
- **Color:** heat shading or data bars for numbers and dates, tags for categories, and one highlight rule per column (for example "> 4.50" or "contains Berlin").
- **Filters:**
  - Pick values from a list.
  - Set a from/to range for numbers and dates.
  - "Contains" for text.
  - Active filters and the sort show as chips above the table.
- **Editing:**
  - Double-click, Enter or start typing to edit a cell.
  - Shift + arrows selects a range, and the status bar shows its sum, average, min and max.
  - Copy and paste blocks to and from spreadsheets.
  - Delete clears cells, and Ctrl/⌘ + Delete removes rows.
  - Every change can be undone (500 steps).
- **Card view:** the grid button shows each row as a card. "Group by" sorts the cards under collapsible headers for any column with a manageable number of values. Dates group by month. Each header shows its count and share, and the current group stays pinned at the top while you scroll. The choice is remembered per file.
- **Phones:** tools sit in a bar at the bottom. Tap a cell twice, or tap a row number, to open the whole row as a form. Swipe sideways in that form to go to the next row.
- **Look:** row height, font, stripes, grid lines, row numbers, pinned first column and text wrapping. App theme (auto, light, dark) and motion level. Formats and widths are remembered per file.
- **Saving:** Save writes back to the opened file where the browser allows it. Otherwise it asks where to save or downloads a copy. "Save a copy as…" exports CSV, TSV, JSON, a standalone web page or Markdown, for all rows or only the rows in view, with raw or formatted values. Unsaved edits are kept in IndexedDB and listed on the start screen for 30 days.
- **Installed app:** a service worker caches the app. The manifest registers it as a handler for `.csv`, `.tsv` and `.txt` files.

## Files

| File | Role |
|---|---|
| `index.html` | Screens and sheets |
| `app.js` | State, rendering, editing, formats, saving |
| `grid.js` | Virtual grid and card list |
| `csv.js` | Parser, separator detection, writer; also runs as a Blob worker |
| `types.js` | Type detection, value parsing, formatting, column stats |
| `app.css` | Layout and table styling, colors only from theme tokens |
| `theme.css`, `mn.css`, `mn.js` | Material Next kit (generated, mood "aurora", expressive) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and install |

No build step and no dependencies. The design follows Material Next, an independent design language built on Material 3. It is not an official Google design.
