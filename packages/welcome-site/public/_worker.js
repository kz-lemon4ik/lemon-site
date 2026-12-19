const aliases = new Map([
  ["/about", "/links"],
  ["/blog", "/media"],
  ["/index", "/"],
]);
const pages = new Set(["/", "/links", "/projects", "/media", "/cv"]);
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const original = url.pathname;
    const russian = original === "/ru" || original.startsWith("/ru/");
    let path = (russian ? original.slice(3) : original).replace(/\/$/, "") || "/";
    if (russian) url.searchParams.set("lang", "ru");
    path = aliases.get(path) ?? path;
    if (!pages.has(path)) return env.ASSETS.fetch(request);
    if (original !== path) {
      url.pathname = path;
      return Response.redirect(url, 301);
    }
    if (path === "/cv" && env.CV_URL && URL.canParse(env.CV_URL)) {
      const pdf = new URL(env.CV_URL);
      if (pdf.protocol === "https:" && !(pdf.origin === url.origin && pdf.pathname === path)) {
        return new Response(null, {
          status: 302,
          headers: { Location: pdf.href, "Cache-Control": "no-store" },
        });
      }
    }
    const selected = url.searchParams.get("lang");
    const auto = selected !== "ru" && selected !== "en";
    const lang = auto
      ? /^ru\b/i.test(request.headers.get("Accept-Language") ?? "")
        ? "ru"
        : "en"
      : selected;
    url.pathname = lang === "ru" ? "/ru" + path : path;
    url.search = "";
    const asset = await env.ASSETS.fetch(new Request(url, request));
    const response = new Response(asset.body, asset);
    response.headers.set("Content-Language", lang);
    response.headers.set(
      "Cache-Control",
      path === "/cv" ? "no-store" : "private, no-cache, no-transform"
    );
    if (auto) response.headers.append("Vary", "Accept-Language");
    return response;
  },
};
