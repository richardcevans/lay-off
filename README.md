# Lay Off!

A Chrome extension that clears popups, cookie banners and dimmed backgrounds with one click, and unlocks scrolling when a site has frozen it.

It collects nothing and sends nothing.

## Install

It is not in the Chrome Web Store, so you load it from a folder. You need Chrome 110 or newer, or another Chromium browser such as Edge or Brave.

1. On [the GitHub page](https://github.com/richardcevans/lay-off), click the green **Code** button, then **Download ZIP**.
2. Unzip it and move the unzipped folder somewhere permanent. The browser runs the extension from there, so it stops working if you move or delete the folder.
3. Open `chrome://extensions` (`edge://extensions` in Edge, `brave://extensions` in Brave).
4. Turn on **Developer mode**.
5. Click **Load unpacked**, open the unzipped folder, and select the **`extension`** folder inside it. Do not select the project folder itself.

   ```
   lay-off-main/
   ├── extension/     <-- select this one
   ├── tests/
   ├── LICENSE.md
   └── README.md
   ```

   > **"Manifest file is missing or unreadable"?** That means the outer folder was selected. Click **Load unpacked** again and select `extension`.

6. In Chrome, click the puzzle-piece icon in the toolbar and pin **Lay Off!** so its button is always visible.

**To update:** download the ZIP again, replace the old files, then click the reload arrow on the Lay Off! card at `chrome://extensions`.

**To remove:** click **Remove** on that card, then delete the folder.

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
