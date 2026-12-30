/** The code of a YouTube video, from any of the links that people copy. */
export function videoIdOf(text: string): string | undefined {
  const link = text.trim();
  const address = /^https?:\/\//i.test(link) ? link : `https://${link}`;
  if (!URL.canParse(address)) return undefined;
  const { hostname, pathname, searchParams } = new URL(address);
  const [, first, second] = pathname.split("/");
  const site = hostname.replace(/^(www|m|music)\./, "");
  let id: string | null | undefined;
  if (site === "youtu.be") id = first;
  else if (site === "youtube.com") id = ["shorts", "live", "embed"].includes(first) ? second : searchParams.get("v");
  return id && /^[\w-]{11}$/.test(id) ? id : undefined;
}

/** The name of a file without its ending. */
export function titleOf(fileName: string): string {
  return fileName.replace(/(?<=.)\.[^.]+$/, "");
}
