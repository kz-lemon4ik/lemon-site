import type { Picture, PictureKind } from "@/lib/api";

const SECTIONS = [
  { id: "summary", kinds: ["badge"] },
  { id: "milestones", kinds: ["milestones", "account", "stars"] },
  { id: "lost", kinds: ["lost", "potential"] },
  { id: "unranked", kinds: ["unranked"] },
] as const satisfies { id: string; kinds: PictureKind[] }[];

const PIXELS_PER_POINT = 2;

export function shownWidth(picture: Pick<Picture, "width">): number {
  return picture.width / PIXELS_PER_POINT;
}

export interface PictureSection {
  id: (typeof SECTIONS)[number]["id"];
  images: Picture[];
}

export function pictureSections(images: Picture[]): PictureSection[] {
  return SECTIONS.map(({ id, kinds }) => ({
    id,
    images: kinds.flatMap((kind) => images.filter((image) => image.kind === kind)),
  })).filter((section) => section.images.length > 0);
}
