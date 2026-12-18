# syberlabs.io

This repository builds the [SyberLabs website](https://syberlabs.io/). Visitors can see how a code change gets reviewed, explore previous work and book a conversation.

- [SyberCore](sybercore/index.html) explains how the files in a change determine who needs to review it.
- [Syber](syber/index.html) shows how a coding job moves from a request to a checked change. The [walkthrough](syber/how/index.html) shows what a reviewer can inspect.
- The [homepage](src/home/page.js) describes **Syber Proof**, a proposed paid comparison of coding agents on a team’s own tasks. The [booking page](book/index.html) handles enquiries.

## Run locally

Use the pnpm version in [package.json](package.json). The development server previews the site. Booking and other server functions have separate configuration.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Edit the right file

| Change | Source |
| --- | --- |
| Homepage copy and layout | [Page](src/home/page.js) and [styles](src/home/home.css) |
| Shared review steps | [Walkthrough data](projects/receipts.js) |
| Navigation, header and footer | [Site data](projects/site-data.js) and [template](projects/project-template.js) |
| Shared appearance and behavior | [Styles](src/styles/) and [scripts](src/site/) |
| Old URLs | [Redirects](_redirects) |

After changing the header or footer, run `node scripts/site-chrome.mjs`. Keep fonts local. Edit source files directly. The build regenerates `dist/` for Cloudflare Pages.

## Check before opening a pull request

```sh
node scripts/site-chrome.mjs --check
pnpm build:site
node scripts/qa.mjs
```
