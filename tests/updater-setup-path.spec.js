import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const main = readFileSync(resolve(process.cwd(), "main.js"), "utf8");

test("updates use the in-place portable updater", () => {
	expect(main).not.toContain("electron-updater");
	expect(main).not.toContain("YTDownloader_Setup");
	expect(main).toContain("inplace-update");
	expect(main).not.toContain("File.Replace");
	expect(main).toContain("update:inplace state=staged");
});
