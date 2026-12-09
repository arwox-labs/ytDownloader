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

test("apply stages the new file and starts a detached helper", () => {
	const main = read("main.js");

	expect(main).toContain("update:inplace state=staged");
	expect(main).toContain("update:inplace state=helper-launched");
	expect(main).toContain("cmd.exe");
	expect(main).toContain("powershell.exe");
	expect(main).toContain("-NoProfile");
	expect(main).not.toContain("YTDownloader_Setup");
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

test("no desktop adoption and no install path file", () => {
	const main = read("main.js");

	expect(main).not.toContain("adoptDesktopCopy");
	expect(main).not.toContain("install-path.txt");
	expect(main).not.toContain("adopt: ok target=");
});
