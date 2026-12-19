# Welcome site

The portfolio at [lemon4ik.kz](https://lemon4ik.kz) uses Vite, TypeScript and Cloudflare Pages.

## Develop

From the repository root, install with `yarn install --frozen-lockfile`, run `yarn dev:welcome` and check changes with `yarn lint:welcome` and `yarn build:welcome`. To test the actual request routing, run `wrangler pages dev packages/welcome-site/dist` after the build.

## Routes

Home, links, projects and media share a navigation shell. A menu click updates the visible panel, document title and social metadata. The browser's Back and Forward actions restore the selected page. The home and language controls only appear inside sections. Click Lemon on the home page or the active menu item to switch themes.

Each route accepts `?lang=en` and `?lang=ru`. The build emits localized HTML, canonical URLs, language alternates, Open Graph metadata and the sitemap. The Pages Worker chooses an asset before the browser runs JavaScript. An explicit language takes priority over the browser's preferred language. The default is English. The old paths `/about` and `/blog` redirect to `/links` and `/media`. Unknown paths use the custom 404.

## Content

- `src/partials` contains the navigation and page markup. Each project is a list item. Four or more projects use two columns on wide screens. Additional projects appear in groups of six.
- `src/metadata.json` contains the public page titles and descriptions.
- `src/stats.json` is a dated snapshot. Replace the full reporting window together, including the 28 consecutive daily view counts per channel and Telegram shares. TikTok demographic percentages describe followers. YouTube percentages describe views. Absent country data is distinct from a measured value below one percent.
- The media page prints on one landscape A4 sheet with the extra details visible.
- `/cv` serves the localized contact page. When a public resume is available, a Pages runtime variable named `CV_URL` can point to its HTTPS URL. The route then returns a temporary redirect with caching disabled.
- The Pages output is `packages/welcome-site/dist`. Only the generated site and public assets belong there. Check both direct page loads and in-page navigation after publishing.

## Interaction checks

The Lemon button uses the five outlines from the bundled Fredoka SemiBold font. The paths form the pointer target. Keep the text label for keyboards and assistive technology. Touch devices can adjust clicks to the nearest target, so the button checks the original press and release positions as well.

After building, run `node --test tests/*.test.mjs` from this package. In a touch viewport, check that tapping a letter changes the theme while tapping the gaps or the centre of the o does nothing. On Links, switch languages and check the profile names stay fixed. Transitions respect the reduced motion preference.
