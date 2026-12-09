const { test, expect } = require("@playwright/test");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pruneArchives } = require("../server/log-receiver");

test("pruneArchives keeps the newest archives", async () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "logs-retention-"));
	try {
		const now = Date.now();
		const names = Array.from({ length: 5 }, (_, index) => `report-${index}.zip`);
		names.forEach((name, index) => {
			const file = path.join(dir, name);
			fs.writeFileSync(file, "archive");
			const mtime = new Date(now - (names.length - index) * 10000);
			fs.utimesSync(file, mtime, mtime);
		});

		const removed = await new Promise((resolve, reject) => {
			pruneArchives(dir, 3, (error, result) => error ? reject(error) : resolve(result));
		});

		expect(fs.readdirSync(dir).filter((name) => name.endsWith(".zip"))).toHaveLength(3);
		expect(removed.sort()).toEqual(["report-0.zip", "report-1.zip"]);
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});
