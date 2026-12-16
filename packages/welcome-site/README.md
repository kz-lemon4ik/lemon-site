# Welcome Site

Personal site for [lemon4ik.kz](https://lemon4ik.kz): a calling card, projects and links. Static pages built with Vite and a few lines of TypeScript, in the same look as [osu!Scans](https://osu.scans.moe).

## Development

```bash
# from the monorepo root
yarn install
yarn dev:welcome     # development server
yarn build:welcome   # production build into packages/welcome-site/dist
```

## Layout

- `index.html`, `projects.html`, `about.html`, `blog.html`, `404.html`: one file per page; Cloudflare Pages serves them at `/`, `/projects`, `/about`, `/blog` and answers unknown addresses with `404.html` and status 404.
- `src/partials/`: the shared head and header, inserted into every page at build time.
- `src/styles.css`: colours, fonts and layout, with the dark and light themes.
- `src/main.ts`: the theme switch (a click on the big name on the home page, or a second click on the current menu item elsewhere), the background that follows the mouse, the sliding menu underline and the header that turns solid on scroll.
- `public/art/` holds landscape backgrounds, portrait backgrounds (`*-mobile.webp`) and the separate 404 pair (`*-lost.webp`).

## Credits

- Fredoka font: SIL Open Font License, `public/fonts/Fredoka-OFL.txt`.
- Social icons: Simple Icons (CC0). The osu! logo belongs to ppy. PDF icon: Bootstrap Icons (MIT).
- The lemon in the favicon: Twemoji (CC-BY 4.0).
