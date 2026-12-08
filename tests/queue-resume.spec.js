const { test, expect } = require("@playwright/test");
const { launchApp } = require("./helpers/electronApp");

test("queue survives through save and load", async () => {
	const { app, page } = await launchApp();
	try {
		const items = [{ url: "https://example.com/v", title: "t", preset: null }];
		const loaded = await page.evaluate((queueItems) =>
			window.electronAPI.ipcRenderer.invoke("queue:save", queueItems)
				.then(() => window.electronAPI.ipcRenderer.invoke("queue:load")), items);
		expect(loaded).toEqual(items);
	} finally {
		await app.close();
	}
});

test("restore with autoResume=false fills the batch input", async () => {
	const urls = ["https://example.com/one", "https://example.com/two"];
	const { app, page } = await launchApp(
		{ autoResume: "false" },
		undefined,
		undefined,
		{ queueItems: urls.map((url) => ({ url, title: "t", preset: null })) },
	);
	try {
		await page.reload();
		await page.waitForFunction(() => {
			const value = document.getElementById("batchUrlsInput")?.value || "";
			return value.split("\n").filter((line) => line.trim()).length === 2;
		}, { timeout: 15000 });
		const batchInput = page.locator("#batchUrlsInput");
		await expect(batchInput).toHaveValue(new RegExp(urls.join("\\n")));
		const value = await batchInput.inputValue();
		expect(value).toContain(urls[0]);
		expect(value).toContain(urls[1]);
		expect(value.split("\n")).toHaveLength(2);
	} finally {
		await app.close();
	}
});
