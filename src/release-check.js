function chooseAsset(assets, version) {
	const setupAsset = assets.find((item) => item.name === `YTDownloader_Setup_${version}.exe`) ||
		assets.find((item) => /^YTDownloader_Setup.*\.exe$/i.test(item.name));
	const asset = setupAsset || assets.find((item) => item.name === "YTDownloader_Portable.exe");
	if (!asset?.browser_download_url) return null;
	return {
		url: asset.browser_download_url,
		size: Number(asset.size) || 0,
		kind: setupAsset ? "setup" : "portable",
		name: asset.name,
	};
}

function compareVersions(a, b) {
	const parts = (value) => String(value).replace(/^v/i, "").split(/[.+-]/).map((part) => /^\d+$/.test(part) ? Number(part) : 0);
	const left = parts(a);
	const right = parts(b);
	for (let index = 0; index < Math.max(left.length, right.length); index++) {
		const leftPart = left[index] || 0;
		const rightPart = right[index] || 0;
		if (leftPart !== rightPart) return leftPart > rightPart ? 1 : -1;
	}
	return 0;
}

async function fetchRelease({ url, version, timeoutMs = 15000 }) {
	try {
		const response = await fetch(url, {
			headers: { Accept: "application/vnd.github+json", "User-Agent": "ytDownloader" },
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!response.ok) throw new Error(`release lookup failed (${response.status})`);
		const body = await response.json();
		const release = Array.isArray(body)
			? body.filter((item) => !item.draft && !item.prerelease)
				.sort((a, b) => compareVersions(b.tag_name, a.tag_name))[0]
			: body;
		if (!release || typeof release !== "object") throw new Error("release lookup failed");
		const releaseVersion = String(release.tag_name || "").replace(/^v/, "");
		const asset = chooseAsset(release.assets || [], releaseVersion);
		if (!releaseVersion || !asset) throw new Error("update asset missing");
		return { ok: true, status: response.status, version: releaseVersion, available: compareVersions(releaseVersion, version) > 0, ...asset };
	} catch (error) {
		return { ok: false, error: error?.message || "update check failed" };
	}
}

module.exports = { chooseAsset, fetchRelease };
