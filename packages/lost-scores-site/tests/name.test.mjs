import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");

function files(folder) {
  return readdirSync(join(site, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.(tsx?|json|html|txt|xml|md|css)$|_headers$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

test("nothing a visitor reads carries the earlier name or address", () => {
  const read = [...files("src"), ...files("public"), join(site, "index.html"), join(site, "package.json"), join(site, "README.md")];
  const left = read.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => /Lost Scores|lost\.lemon4ik\.kz|replays\.lemon4ik\.kz|osu-lost-scores/.test(line) && !/const EARLIER_/.test(line))
      .map((line) => `${file.slice(site.length + 1)}: ${line.trim().slice(0, 120)}`),
  );
  assert.deepEqual(left, []);
});

async function releaseModule() {
  const out = await build({
    entryPoints: [join(site, "src/lib/release.ts")],
    bundle: true,
    format: "esm",
    write: false,
    external: ["react"],
    logLevel: "error",
  });
  return import(`data:text/javascript,${encodeURIComponent(out.outputFiles[0].text.replace(/import \{[^}]*\} from "react";/, "const useState = () => [], useEffect = () => {};"))}`);
}

const NEW = "https://github.com/kz-lemon4ik/osu-scans/releases/download/v7.27.0/";
const asset = (base) => (name) => ({ name, size: name.length, browser_download_url: `${base}${name}` });

test("a release that carries both names offers the files under the new one", async () => {
  const { parseRelease } = await releaseModule();
  const names = [
    "lost-scores-7.27.0-linux-x64.tar.gz",
    "osu-scans-7.27.0-linux-x64.tar.gz",
    "osu-scans-7.27.0-windows-x64.exe",
    "lost-scores-7.27.0-windows-x64.exe",
    "lost-scores-7.27.0-macos-arm64.zip",
    "osu-scans-7.27.0-macos-arm64.zip",
    "osu-scans-cli-7.27.0-windows-x64.zip",
    "osu-scans-cli-7.27.0-macos-arm64.zip",
    "SHA256SUMS",
    "SHA256SUMS.minisig",
  ];
  for (const assets of [names, [...names].reverse()]) {
    const release = parseRelease({ tag_name: "v7.27.0", published_at: "2026-12-05T00:00:00Z", assets: assets.map(asset(NEW)) });
    assert.deepEqual(
      Object.fromEntries(Object.entries(release.files).map(([platform, file]) => [platform, file.name])),
      { linux: "osu-scans-7.27.0-linux-x64.tar.gz", windows: "osu-scans-7.27.0-windows-x64.exe", macos: "osu-scans-7.27.0-macos-arm64.zip" },
    );
    assert.deepEqual(
      Object.fromEntries(Object.entries(release.cli).map(([platform, file]) => [platform, file.name])),
      { windows: "osu-scans-cli-7.27.0-windows-x64.zip", macos: "osu-scans-cli-7.27.0-macos-arm64.zip" },
    );
    assert.equal(release.page, "https://github.com/kz-lemon4ik/osu-scans/releases/tag/v7.27.0");
    assert.equal(release.sums.name, "SHA256SUMS");
    assert.equal(release.signature.name, "SHA256SUMS.minisig");
  }
});

test("a release from before the new name still offers its files", async () => {
  const { parseRelease } = await releaseModule();
  for (const [base, mirror] of [
    ["https://github.com/kz-lemon4ik/osu-lost-scores/releases/download/v0.7.27/", false],
    ["https://lost.lemon4ik.kz/dl/v0.7.27/", true],
    ["https://osu.scans.moe/dl/v0.7.27/", true],
  ]) {
    const assets = ["lost-scores-0.7.27-windows-x64.exe", "lost-scores-cli-0.7.27-windows-x64.zip"].map(asset(base));
    const release = parseRelease({ tag_name: "v0.7.27", published_at: "2026-11-20T00:00:00Z", assets }, mirror);
    assert.equal(release.files.windows?.url, `${base}lost-scores-0.7.27-windows-x64.exe`);
    assert.equal(release.cli.windows?.name, "lost-scores-cli-0.7.27-windows-x64.zip");
  }
});

test("a file from anywhere else is not offered", async () => {
  const { parseRelease } = await releaseModule();
  for (const [base, mirror] of [
    ["https://osu.scans.moe.evil.test/dl/", true],
    ["https://evil.test/osu.scans.moe/dl/", true],
    ["https://github.com/kz-lemon4ik/osu-scans-fork/releases/download/v7.27.0/", false],
    ["https://github.com/someone/osu-scans/releases/download/v7.27.0/", false],
    ["https://osu.scans.moe/dl/", false],
  ]) {
    const release = parseRelease({ tag_name: "v7.27.0", published_at: "2026-12-05T00:00:00Z", assets: ["osu-scans-7.27.0-windows-x64.exe", "SHA256SUMS"].map(asset(base)) }, mirror);
    assert.deepEqual([release.files, release.cli, release.sums], [{}, {}, null], base);
  }
});
