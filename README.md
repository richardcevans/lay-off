# Lay Off!

A Chrome extension that clears popups, cookie banners and dimmed backgrounds with one click, and unlocks scrolling when a site has frozen it.

It collects nothing and sends nothing.

## Install

1. Download this project and unzip it if needed.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `extension` folder.
4. Pin Lay Off! from the puzzle-piece menu.

Keep the folder where it is, because Chrome loads the extension from there. It also works in other Chromium browsers such as Edge and Brave.

## Use

Click the button or press **Alt+Shift+X**. The badge shows how many overlays were hidden. You can change the shortcut at `chrome://extensions/shortcuts`.

- If it hides something you wanted, reload the page.
- If a site brings its popup back, click again.
- It cannot run on Chrome's own pages or the Chrome Web Store. The badge says `n/a` there.
- It hides what is in the way. It does not fetch text a site never sent, so most hard paywalls stay up.

## Privacy, and how to check it

| Claim | Where to look |
| --- | --- |
| It can only touch a tab when you click | `manifest.json` asks for `activeTab` and `scripting`, with no site access |
| It cannot read your history, cookies or tab list | Those permissions are not requested |
| The background script cannot contact any server | The security policy in `manifest.json` sets `connect-src 'none'` |
| The page script contacts nobody | `layoff.js` is one short, readable file with no network or storage calls |
| Nobody can push an update to you | An unpacked copy never updates itself |

There are no dependencies and no build step, so the code you read is the code that runs.

## Tests

```
npm install playwright
npx playwright install chromium
node tests/run.mjs
```

The tests load the real extension, click its button on sample pages, and fail if any network, storage or tracking call appears in the code.

## License

The source is available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): free to use, change and share for noncommercial purposes. Commercial use needs a separate paid license. Open a GitHub issue to ask.

This project does not take code contributions.
