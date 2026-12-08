const fs = require("node:fs");
const path = require("node:path");

function queuePath(userData) {
	return path.join(userData, "queue.json");
}

function isPlainObject(value) {
	if (value === null || typeof value !== "object") return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

function normalizeItems(items) {
	if (!Array.isArray(items)) return [];
	const normalized = [];
	for (const item of items) {
		if (normalized.length >= 300) break;
		if (!item || typeof item.url !== "string" || item.url.length === 0) continue;
		normalized.push({
			url: item.url,
			title: typeof item.title === "string" ? item.title : item.url,
			preset: isPlainObject(item.preset) ? item.preset : null,
		});
	}
	return normalized;
}

function loadQueue(userData) {
	const target = queuePath(userData);
	if (!fs.existsSync(target)) return [];
	try {
		const contents = fs.readFileSync(target, "utf8");
		const data = JSON.parse(contents);
		if (!data || data.v !== 1 || !Array.isArray(data.items)) return null;
		return normalizeItems(data.items);
	} catch (_) {
		return null;
	}
}

function saveQueue(userData, items) {
	const target = queuePath(userData);
	const temporary = target + ".tmp";
	try {
		const data = JSON.stringify({ v: 1, updatedAt: Date.now(), items: normalizeItems(items) });
		fs.writeFileSync(temporary, data, "utf8");
		fs.renameSync(temporary, target);
		return true;
	} catch (_) {
		try { fs.unlinkSync(temporary); } catch (_) {}
		return false;
	}
}

module.exports = { queuePath, loadQueue, saveQueue };
