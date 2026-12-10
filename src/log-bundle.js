const crypto = require("node:crypto");
const path = require("node:path");

const LOG_FILES = [
	{ name: "app.log", limit: 524288 },
	{ name: "clipboard.log", limit: 131072 },
	{ name: "ytdlp.log", limit: 262144 },
	{ name: "update.log", limit: 65536 },
	{ name: "cleanup.log", limit: 16384 }
];
const EVENTS_LIMIT = 524288;
const BUNDLE_MAX_BYTES = 1800000;

function logsDir(userData) {
	return path.join(userData, "logs");
}

function tailOf(buffer, limit) {
	return buffer.length <= limit ? buffer : buffer.subarray(buffer.length - limit);
}

function eventLines(events) {
	return String(events).split(/\r?\n/);
}

function parseEvent(line) {
	try {
		return JSON.parse(line);
	} catch {
		return null;
	}
}

function fingerprint({ journals, events }) {
	const hash = crypto.createHash("sha256");
	for (const journal of [...journals].sort((a, b) => a.name.localeCompare(b.name))) {
		const name = Buffer.from(journal.name, "utf8");
		const data = Buffer.isBuffer(journal.data) ? journal.data : Buffer.from(journal.data);
		const header = Buffer.alloc(8);
		header.writeUInt32BE(name.length, 0);
		header.writeUInt32BE(data.length, 4);
		hash.update(header).update(name).update(data);
	}
	const filteredEvents = eventLines(events).filter((line) => {
		const value = parseEvent(line);
		return !(value && (value.code === "upload" || value.component === "logs"));
	}).join("\n");
	hash.update(filteredEvents, "utf8");
	return hash.digest("hex");
}

function isDuplicate({ previous, current }) {
	return previous !== "" && previous === current;
}

function isEmptyBundle({ events, journals }) {
	const nonUploadLines = eventLines(events).filter((line) => {
		const value = parseEvent(line);
		return !(value && value.code === "upload");
	});
	return nonUploadLines.length <= 1 && journals.reduce((sum, journal) => sum + journal.data.length, 0) === 0;
}

module.exports = {
	LOG_FILES,
	EVENTS_LIMIT,
	BUNDLE_MAX_BYTES,
	logsDir,
	tailOf,
	fingerprint,
	isDuplicate,
	isEmptyBundle
};
