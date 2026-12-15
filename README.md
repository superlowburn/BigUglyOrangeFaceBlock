<p align="center">
  <img src="public/icons/icon.svg" width="128" height="128" alt="Big Ugly Orange Face logo">
</p>

# Big Ugly Orange Face

> Frosts over pictures of the Orange One so you don't see that Big Ugly Orange Face everywhere.

Big Ugly Orange Face is a Chrome extension that frosts likely pictures of Donald Trump while leaving ordinary images and videos visible. It works locally using descriptions, filenames, captions, links, nearby titles, and video posters. It does not perform face recognition or upload page content.

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/ekjffgnoilolmfkbiijaeleklimmcoam) · [Demo & landing page](https://automadic.ai/big-ugly-orange-face/) · [Download v0.1.2 ZIP](https://github.com/superlowburn/BigUglyOrangeFaceBlock/releases/tag/v0.1.2)

## What it does

- Frosts likely subject matches on every website.
- Reveals one frosted item when you click it.
- Lets you frost that item again.
- Applies subject toggles and matching-word edits to open pages.
- Pauses and mutes matched native videos.
- Withholds matched YouTube and Vimeo embeds until you reveal them.
- Stores settings locally.

## Install the ZIP

Chrome cannot load the ZIP directly. Download and extract it first.

1. Download [big-ugly-orange-face-0.1.2.zip](big-ugly-orange-face-0.1.2.zip).
2. Double-click the ZIP to extract it.
3. Open `chrome://extensions` in Chrome.
4. Turn on **Developer mode**.
5. Click **Load unpacked**.
6. Select the extracted `big-ugly-orange-face-0.1.2` folder. It should contain `manifest.json` at its top level.

## Install from source

You need Node.js 22 or newer.

```sh
npm ci
npm run build
```

In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select this repository's `dist` folder.

## Use

1. Protection starts on unless you previously turned it off. Edit matching words in Settings.
2. Click **Show** to reveal one item or **Hide** to frost it again. On large items, **Why hidden?** explains the match without revealing it.
3. Open the toolbar popup to pause globally for 15 minutes, resume early, or disable protection for the current hostname.
4. The popup counts items currently hidden on this page and first hides since Monday (local time). Revealing, re-frosting or pausing does not count the same element twice. Reloading creates new items.

## Development

```sh
npm ci
npm run verify
```

The production extension is built into `dist/`.
