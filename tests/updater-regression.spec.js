import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const read = (file) => readFileSync(resolve(root, file), "utf8");

test("update download streams with progress", () => {
	const main = read("main.js");
	const start = main.indexOf('ipcMain.handle("update:download"');
	const end = main.indexOf("ipcMain.handle(", start + 1);
	const handler = main.slice(start, end === -1 ? undefined : end);

	expect(main).toContain("createWriteStream");
	expect(main).toContain("update:progress");
	expect(handler).not.toContain("arrayBuffer()");
});

test("apply helper is hidden and logged to temp", () => {
	const main = read("main.js");

	expect(main).toContain("windowsHide: true");
	expect(main).toMatch(/-WindowStyle Hidden|WindowStyle/);
	expect(main).toContain("ytdownloader-update.log");
	expect(main).toContain("Move-Item");
	expect(main).not.toContain("timeout /t 3");
});

test("progress bar is wired", () => {
	const preferences = read("src/preferences.js");
	const html = read("html/index.html");

	expect(preferences).toContain("update:progress");
	expect(preferences).toContain("update:state");
	expect(preferences).toContain("setUpdatePercent");
	expect(html).toContain("updateProgressBar");
	expect(html).toContain("update-gradient");
	expect(html).toContain("update-progress");
});

test("desktop copy is adopted on first run", () => {
	const main = read("main.js");

	expect(main).toContain("install-path.txt");
	expect(main).toContain("adoptDesktopCopy");
	expect(main).toContain("adopt: ok target=");
	expect(main).toContain('desktopPath: app.getPath("desktop")');
	const ready = main.slice(main.indexOf("app.whenReady().then(async () => {"), main.indexOf("await initialize();"));
	expect(ready).toContain("adoptDesktopCopy()");
});
