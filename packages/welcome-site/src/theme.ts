type Theme = "dark" | "light";
const STRENGTH = 4;
const root = document.documentElement;
const art = document.querySelector<HTMLElement>(".sharp");

const portrait = matchMedia("(orientation: portrait)");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const mouse = matchMedia("(hover: hover) and (pointer: fine)");

const artFiles: Record<Theme, { wide: string; tall: string }> = root.classList.contains("lost")
  ? {
      dark: { wide: "/art/rem-lost.webp", tall: "/art/rem-lost.webp" },
      light: { wide: "/art/ram-lost.webp", tall: "/art/ram-lost.webp" },
    }
  : {
      dark: { wide: "/art/rem-dark.webp", tall: "/art/rem-mobile.webp" },
      light: { wide: "/art/rem-light.webp", tall: "/art/ram-mobile.webp" },
    };

function currentTheme(): Theme {
  return root.dataset.theme === "light" ? "light" : "dark";
}

function applyTheme(theme: Theme): void {
  root.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "light" ? "#f3f1f7" : "#1d1c22");
  document.querySelector(".name")?.setAttribute("aria-pressed", String(theme === "light"));
}

async function loadArt(theme: Theme): Promise<void> {
  if (!art) {
    return;
  }
  const image = new Image();
  image.src = artFiles[theme][portrait.matches ? "tall" : "wide"];
  await image.decode().catch(() => undefined);
}

function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem("theme", theme);
  } catch {
    return;
  }
}

async function toggleTheme(update: () => void): Promise<void> {
  const next: Theme = currentTheme() === "light" ? "dark" : "light";
  saveTheme(next);
  await loadArt(next);
  if (still.matches || typeof document.startViewTransition !== "function") {
    applyTheme(next);
    update();
    return;
  }
  document.startViewTransition(() => {
    applyTheme(next);
    update();
  });
}

function followMouse(layer: HTMLElement): void {
  let target = [0, 0];
  let shift = [0, 0];
  let frame = 0;
  portrait.addEventListener("change", () => {
    cancelAnimationFrame(frame);
    frame = 0;
    target = [0, 0];
    shift = [0, 0];
    layer.style.transform = "";
  });
  const step = () => {
    shift = shift.map((value, axis) => value + (target[axis] - value) * 0.14);
    layer.style.transform = `translate3d(${shift[0].toFixed(2)}px, ${shift[1].toFixed(2)}px, 0)`;
    const moving = shift.some((value, axis) => Math.abs(target[axis] - value) > 0.05);
    frame = moving ? requestAnimationFrame(step) : 0;
  };
  addEventListener(
    "pointermove",
    (event) => {
      if (
        event.pointerType !== "mouse" ||
        !mouse.matches ||
        still.matches ||
        portrait.matches ||
        !root.classList.contains("home")
      ) {
        return;
      }
      target = [
        (0.5 - event.clientX / innerWidth) * 2 * STRENGTH,
        (0.5 - event.clientY / innerHeight) * 2 * STRENGTH,
      ];
      if (!frame) {
        frame = requestAnimationFrame(step);
      }
    },
    { passive: true }
  );
}

export function setupTheme(update: () => void) {
  applyTheme(currentTheme());
  if (art && !root.classList.contains("lost")) followMouse(art);
  return () => toggleTheme(update);
}
