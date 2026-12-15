import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const pages = ["index", "projects", "about", "blog", "404"];
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

function partials(): Plugin {
  return {
    name: "partials",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const page = ctx.path.replace(/^\//, "").replace(/\.html$/, "") || "index";
        return html.replace(/<!-- partial:(\w+) -->/g, (_, name: string) =>
          readFileSync(here(`src/partials/${name}.html`), "utf8")
            .trim()
            .replace(`data-page="${page}"`, `data-page="${page}" aria-current="page"`)
        );
      },
    },
    configureServer(server) {
      server.middlewares.use(cleanUrls);
    },
    configurePreviewServer(server) {
      server.middlewares.use(cleanUrls);
    },
  };
}

function cleanUrls(req: { url?: string }, _res: unknown, next: () => void): void {
  const path = (req.url ?? "/").split("?")[0];
  if (pages.includes(path.slice(1))) {
    req.url = `${path}.html`;
  }
  next();
}

export default defineConfig({
  plugins: [partials()],
  appType: "mpa",
  build: {
    rollupOptions: {
      input: Object.fromEntries(pages.map((page) => [page, here(`${page}.html`)])),
    },
  },
});
