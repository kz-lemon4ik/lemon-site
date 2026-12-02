import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pictureSections, shownWidth } from "../src/lib/pictures.ts";

test("pictures stand in the sections and the order of the program", () => {
  const kinds = ["potential", "unranked", "stars", "lost", "badge", "account", "milestones"];
  const sections = pictureSections(kinds.map((kind) => ({ kind })));
  assert.deepEqual(
    sections.map((section) => [section.id, section.images.map((image) => image.kind)]),
    [
      ["summary", ["badge"]],
      ["milestones", ["milestones", "account", "stars"]],
      ["lost", ["lost", "potential"]],
      ["unranked", ["unranked"]],
    ],
  );
});

test("a section without pictures is left out", () => {
  assert.deepEqual(
    pictureSections([{ kind: "lost" }]).map((section) => section.id),
    ["lost"],
  );
  assert.deepEqual(pictureSections([]), []);
});

test("sections and pictures have the names of the program", () => {
  const texts = JSON.parse(readFileSync(new URL("../src/locales/en.json", import.meta.url), "utf8"));
  assert.deepEqual(texts.pictures.sections, { summary: "Summary", milestones: "Milestones", lost: "Lost scores", unranked: "Unranked PP" });
  assert.deepEqual(texts.pictures.kinds, {
    badge: "Badge",
    milestones: "Plays",
    account: "Account",
    stars: "Stars",
    lost: "Lost scores",
    potential: "Potential Top",
    unranked: "Potential Top",
  });
  assert.equal(texts.profile.tool.lostTab, "Lost scores");
  assert.equal(texts.profile.tool.top, "Potential Top");
});

test("a picture is never shown larger than the size it was drawn for", () => {
  assert.equal(shownWidth({ width: 1040 }), 520);
  assert.equal(shownWidth({ width: 1960 }), 980);
});
