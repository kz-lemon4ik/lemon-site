export const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const gtkWebKit = /\(X11; Linux .*AppleWebKit\/.* Version\/.* Safari\//.test(navigator.userAgent);

export function smoothly(update: () => void): void {
  if (prefersReducedMotion.matches) {
    update();
    return;
  }
  if (!gtkWebKit && typeof document.startViewTransition === "function") {
    document.startViewTransition(update);
    return;
  }
  const lang = document.documentElement.lang;
  update();
  if (document.documentElement.lang !== lang) {
    document
      .querySelectorAll(
        ".nav [data-en], main:not([hidden]) [data-en], .media:not([hidden]) #comparison, .media:not([hidden]) .period, .media:not([hidden]) #extras"
      )
      .forEach((el) =>
        el.animate?.([{ opacity: 0.3 }, { opacity: 1 }], { duration: 280, easing: "ease" })
      );
  }
}
