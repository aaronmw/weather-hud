This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
pnpm dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [https://weather-hud.localhost](https://weather-hud.localhost) with your
browser. The dotfiles-managed router proxies it to strict upstream
`127.0.0.1:3035`.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

The HUD uses Lexend by default and serves the font locally through [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Development panel

The gear opens the same `@aaronmw/dev-panel` used by Three Dee Blocks and Pong. `pnpm dev` loads the TypeScript and CSS directly from a sibling `../dev-panel` checkout or from `~/Projects/dev-panel` when working in a separate worktree. Edits to either file are picked up by the dev server. Set `DEV_PANEL_PATH` to select a different checkout. Without a checkout, development uses the installed package when available. CI skips checkout discovery. The production gear opens a compact animation panel with an animation FPS slider and per-effect switches. Burn-in movement, clouds, rain, and snow share that frame rate. At 0 FPS they hold their initial positions. The browser saves those choices separately from development settings and forecast previews.

## Deploy on Netlify

This project is set up for local Netlify deploys. Run these once if the repo is not linked to the Netlify site yet:

```bash
pnpm dlx netlify-cli@26.1.0 login
pnpm dlx netlify-cli@26.1.0 link
```

Then deploy from this machine:

```bash
pnpm deploy:prod
```

`deploy:prod` runs a local Netlify build, then publishes the production deploy. If you have already run `pnpm netlify:build` and only want to upload that existing output, use:

```bash
pnpm deploy:prod:no-build
```

For a draft deploy, run `pnpm deploy:preview`.
