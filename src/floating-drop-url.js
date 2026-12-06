const youtubeHosts = new Set([
	"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
]);

/** @param {URL} url */
export function youtubeVideoId(url) {
	const segments = url.pathname.split("/");
	let id;
	if (url.hostname === "youtu.be" && segments.length === 2) {
		id = segments[1];
	} else if (youtubeHosts.has(url.hostname)) {
		if (url.pathname === "/watch") id = url.searchParams.get("v");
		if (segments.length === 3 && ["shorts", "live", "embed"].includes(segments[1])) {
			id = segments[2];
		}
	}
	return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** @param {string} url A validated HTTP(S) URL. */
export function batchUrlKey(url) {
	const id = youtubeVideoId(new URL(url));
	return id ? `youtube:${id}` : url;
}

/** @param {unknown} raw */
export function parseFloatingDropUrl(raw) {
	if (typeof raw !== "string" || raw.length > 8192) return null;
	const text = raw.trim();
	if (!/^https?:\/\/[^\s\u0000-\u001f\u007f]+$/iu.test(text)) return null;
	const url = URL.parse(text);
	if (!url || url.username || url.password) return null;

	const id = youtubeVideoId(url);
	if (id) return `https://www.youtube.com/watch?v=${id}`;
	if (youtubeHosts.has(url.hostname) || url.hostname === "youtu.be") return null;
	return url.href;
}
