type Theme = "dark" | "light";
type Line = [left: number, width: number];

const STRENGTH = 4;
const LINE_KEY = "nav-line";

const root = document.documentElement;
const isHome = root.classList.contains("home");
const art = document.querySelector<HTMLElement>(".art");
const bar = document.querySelector<HTMLElement>(".bar");
const nameButton = document.querySelector<HTMLButtonElement>(".name");
const current = isHome ? null : document.querySelector<HTMLAnchorElement>('.nav a[aria-current="page"]');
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
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f3f1f7" : "#1d1c22");
  const hint = `Switch to ${theme === "light" ? "dark" : "light"} theme`;
  nameButton?.setAttribute("aria-pressed", String(theme === "light"));
  nameButton?.setAttribute("title", hint);
  current?.setAttribute("title", hint);
}

function store(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    return;
  }
}

async function loadArt(theme: Theme): Promise<void> {
  if (!art) {
    return;
  }
  const image = new Image();
  image.src = artFiles[theme][portrait.matches ? "tall" : "wide"];
  await image.decode().catch(() => undefined);
}

async function toggleTheme(): Promise<void> {
  const next: Theme = currentTheme() === "light" ? "dark" : "light";
  store(localStorage, "theme", next);
  await loadArt(next);
  if (still.matches || typeof document.startViewTransition !== "function") {
    applyTheme(next);
    return;
  }
  document.startViewTransition(() => applyTheme(next));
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
      if (event.pointerType !== "mouse" || !mouse.matches || still.matches || portrait.matches) {
        return;
      }
      target = [(0.5 - event.clientX / innerWidth) * 2 * STRENGTH, (0.5 - event.clientY / innerHeight) * 2 * STRENGTH];
      if (!frame) {
        frame = requestAnimationFrame(step);
      }
    },
    { passive: true }
  );
}

function takeLine(): Line | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(LINE_KEY) ?? "null");
    sessionStorage.removeItem(LINE_KEY);
    return Array.isArray(saved) && saved.length === 2 ? [Number(saved[0]), Number(saved[1])] : null;
  } catch {
    return null;
  }
}

function rememberLeaving(event: MouseEvent): void {
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href^='/']") : null;
  if (!link || link === current) {
    return;
  }
  const target = link.getAttribute("href");
  store(sessionStorage, "from", isHome ? "home" : target === "/" ? "inner" : "page");
  const line = current?.querySelector<HTMLElement>(".line");
  if (line && target !== "/") {
    const box = line.getBoundingClientRect();
    store(sessionStorage, LINE_KEY, JSON.stringify([box.left, box.width]));
  }
}

function arrive(): void {
  const from = takeLine();
  const line = current?.querySelector<HTMLElement>(".line");
  if (line && from && !still.matches) {
    const box = line.getBoundingClientRect();
    line.style.transform = `translateX(${from[0] - box.left}px)`;
    line.style.width = `${from[1]}px`;
    line.getBoundingClientRect();
    line.classList.add("is-moving");
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      root.classList.remove("from-home", "from-inner");
      if (line) {
        line.style.transform = "";
        line.style.width = "";
      }
    })
  );
}

function watchScroll(header: HTMLElement): void {
  const update = () => header.classList.toggle("is-solid", scrollY > 4);
  addEventListener("scroll", update, { passive: true });
  update();
}

function setupContact(): void {
  const address = document.querySelector<HTMLElement>(".contact .link span");
  const copy = document.querySelector<HTMLButtonElement>(".copy-email");
  const status = document.querySelector<HTMLElement>(".contact [role=status]");
  if (!address || !copy || !status || !navigator.clipboard?.writeText) {
    return;
  }
  const icon = copy.firstElementChild!;
  let reset: number;
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(address.innerText);
      copy.textContent = "Copied";
      status.textContent = "Email address copied";
    } catch {
      window.getSelection()?.selectAllChildren(address);
      copy.textContent = "Retry";
      status.textContent = "Copy failed. The email address is selected for manual copying.";
    }
    clearTimeout(reset);
    reset = window.setTimeout(() => {
      copy.replaceChildren(icon);
      status.textContent = "";
    }, 2000);
  });
}

applyTheme(currentTheme());
setupContact();
arrive();
addEventListener("click", rememberLeaving);
nameButton?.addEventListener("click", () => void toggleTheme());
current?.addEventListener("click", (event) => {
  event.preventDefault();
  void toggleTheme();
});
if (art && isHome) {
  followMouse(art);
}
if (bar) {
  watchScroll(bar);
}
