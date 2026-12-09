import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const main = readFileSync(resolve(process.cwd(), "main.js"), "utf8");
const releaseCheck = readFileSync(resolve(process.cwd(), "src/release-check.js"), "utf8");

const sliceBetween = (source, startText, endText) => {
	const start = source.indexOf(startText);
	const end = source.indexOf(endText, start + startText.length);
	return source.slice(start, end === -1 ? undefined : end);
};

test("fork update check prefers the setup asset and records its kind", () => {
	expect(releaseCheck).toContain("YTDownloader_Setup_${version}.exe");
	expect(releaseCheck).toContain("kind: setupAsset ? \"setup\" : \"portable\"");
});

test("setup apply starts hidden and logs that it started", () => {
	const apply = sliceBetween(main, "const applyForkUpdate", "ipcMain.handle(");

	expect(apply).toContain("\"/S\"");
	expect(apply).toContain("\"--force-run\"");
	expect(apply).toContain("\"--updated\"");
	expect(apply).toContain("detached: true");
	expect(apply).toContain("windowsHide: true");
	expect(apply).toContain("update:apply setup=started");
});

test("setup apply is guarded to Windows and logs unsupported platforms", () => {
	const apply = sliceBetween(main, "const applyForkUpdate", "ipcMain.handle(");

	expect(apply).toContain('process.platform === "win32"');
	expect(apply).toContain("update:apply setup=unsupported");
});

test("electron updater is required once and gated to installed builds", () => {
	expect(main.match(/require\("electron-updater"\)/g) || []).toHaveLength(1);
	expect(main).toContain("app.isPackaged");
	expect(main).toContain("PORTABLE_EXECUTABLE_FILE");
	expect(main).toContain("autoUpdater.quitAndInstall");
	expect((main.match(/update:electron state=/g) || []).length).toBeGreaterThanOrEqual(4);
});
