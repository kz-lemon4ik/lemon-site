import { build } from "esbuild";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(site, "src");

const sitePaths = {
  name: "site",
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) =>
      build.resolve(`./${args.path.slice(2)}`, { resolveDir: src, kind: args.kind }),
    );
    build.onLoad({ filter: /src[\\/]lib[\\/]i18n\.ts$/ }, (args) => ({
      contents: readFileSync(args.path, "utf8").replace(/import\.meta\.glob<[^>]*>\([\s\S]*?\]\)/, "({} as Record<string, never>)"),
      loader: "ts",
    }));
  },
};

function pretendBrowser() {
  if (globalThis.window) {
    return;
  }
  const kept = new Map();
  const media = { matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  globalThis.localStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    removeItem: (key) => kept.delete(key),
  };
  globalThis.window = {
    scrollY: 0,
    innerWidth: 1440,
    innerHeight: 900,
    location: { pathname: "/", hash: "", search: "", origin: "http://site.test" },
    matchMedia: () => media,
    addEventListener() {},
    removeEventListener() {},
    localStorage: globalThis.localStorage,
  };
  globalThis.matchMedia = globalThis.window.matchMedia;
}

export async function render(entry) {
  pretendBrowser();
  const out = await build({
    stdin: { contents: entry, resolveDir: site, loader: "tsx", sourcefile: "entry.tsx" },
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
    jsx: "automatic",
    logLevel: "error",
    loader: { ".css": "empty", ".svg": "text", ".webp": "empty", ".png": "empty" },
    plugins: [sitePaths],
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  });
  const dir = mkdtempSync(join(tmpdir(), "site-render-"));
  const file = join(dir, "entry.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  try {
    return (await import(pathToFileURL(file).href)).html;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const providers = `
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "@/lib/auth";
const guest = { me: null, ready: true, logout: async () => undefined, refresh: () => undefined };
const pageAt = (path, node) => renderToStaticMarkup(<AuthContext.Provider value={guest}><MemoryRouter initialEntries={[path]}>{node}</MemoryRouter></AuthContext.Provider>);
const page = (node) => pageAt("/", node);
`;
