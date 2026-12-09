const { test, expect } = require("@playwright/test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { launchApp } = require("./helpers/electronApp");

test("update check does not throw because electronUpdates is out of scope", async () => {
	test.setTimeout(60000);
	const { app, page } = await launchApp();
	try {
		await page.waitForFunction(() => typeof window.switchView === "function");
		await page.click("#aboutWin");
		await page.waitForSelector("#view-about.active");
		await page.click("#checkUpdateBtn");
		await page.waitForFunction(() => document.getElementById("updateStatus")?.textContent.trim().length > 0);
		const userData = await app.evaluate(({ app: electron }) => electron.getPath("userData"));
		const log = readFileSync(join(userData, "main.log"), "utf8");
		expect(log).not.toContain("electronUpdates is not defined");
		expect(log).not.toContain("ReferenceError");
	} finally {
		await app.close();
	}
});
