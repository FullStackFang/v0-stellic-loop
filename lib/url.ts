export function appUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/$/, "");
  return `${base}${path}`;
}

/** The path of a link to one of Loopd's own pages (the live site or this app's own address), else null. */
export function ownPath(link: string | null): string | null {
  if (!link) return null;
  try {
    const url = new URL(link), app = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
    const ours = /(^|\.)getloopdin\.social$/i.test(url.hostname) || (!!app && url.host === new URL(app).host);
    return ours && url.pathname !== "/" ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
}
