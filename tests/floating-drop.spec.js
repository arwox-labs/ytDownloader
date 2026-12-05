const { test, expect } = require("@playwright/test");
const { tmpdir } = require("node:os");
const { launchApp, clearExecutedCommands } = require("./helpers/electronApp");

const firstVideo = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const secondVideo = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";

async function openFloatingDrop(app, page, autoStart) {
	await page.evaluate(() => window.electronAPI.setFloatingDropSettings({ enabled: false, autoStart: false, opacity: 0.6 }));
	const overlayPromise = app.waitForEvent("window", {
		predicate: (window) => window !== page,
	});
	await page.evaluate((startImmediately) =>
		window.electronAPI.setFloatingDropSettings({
			enabled: true,
			autoStart: startImmediately,
			opacity: 0.6,
		}), autoStart);
	const overlay = await overlayPromise;
	await overlay.waitForURL("**/floating-drop.html");
	await expect(overlay.locator("#floatingDropTarget")).toBeAttached();
	return overlay;
}

async function dropLinks(overlay, links) {
	await overlay.locator("#floatingDropTarget").evaluate((target, payloads) => {
		for (const [mime, value] of payloads) {
			const transfer = new DataTransfer();
			transfer.setData(mime, value);
			target.dispatchEvent(new DragEvent("drop", {
				bubbles: true,
				cancelable: true,
				dataTransfer: transfer,
			}));
		}
	}, links);
}

test("floating drop collects unique links and opens Multiple without downloading", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await clearExecutedCommands(page);
		const overlay = await openFloatingDrop(app, page, false);
		const count = overlay.locator("#floatingDropCount");
		const status = overlay.locator("#floatingDropStatus");
		await expect(count).toHaveText("0");
		await expect(overlay.locator(".basket")).toHaveCSS("opacity", "0.6");

		await dropLinks(overlay, [["text/uri-list", firstVideo + "&list=PL123456789"]]);
		await expect(count).toHaveText("1");
		await expect(status).toHaveAttribute("data-result", "added");

		await dropLinks(overlay, [["text/plain", "https://youtu.be/dQw4w9WgXcQ"]]);
		await expect(status).toHaveAttribute("data-result", "duplicate");
		await expect(count).toHaveText("1");

		await dropLinks(overlay, [["text/plain", "URL: " + firstVideo + " URL: " + secondVideo]]);
		await expect(status).toHaveAttribute("data-result", "invalid");
		await expect(count).toHaveText("1");

		await dropLinks(overlay, [["text/plain", secondVideo]]);
		await expect(count).toHaveText("2");
		await overlay.locator("#floatingDropTarget").evaluate((target) => target.click());
		await expect(page.locator("#multipleModeSection")).toBeVisible();
		await expect(page.locator("#batchUrlsInput")).toHaveValue(firstVideo + "\n" + secondVideo);
		expect(await page.evaluate(() => window.__executedCommands)).toEqual([]);
	} finally {
		await app.close();
	}
});

test("floating drop auto-start submits burst links once each without expanding a playlist", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir(), maxActiveDownloads: 1 });
	try {
		await clearExecutedCommands(page);
		const overlay = await openFloatingDrop(app, page, true);
		await dropLinks(overlay, [
			["text/uri-list", firstVideo + "&list=PL123456789"],
			["text/plain", "https://youtu.be/dQw4w9WgXcQ"],
			["text/plain", secondVideo],
		]);

		const downloadCommands = () => page.evaluate(() => window.__executedCommands
			.filter((args) => args.includes("-f")));
		await expect.poll(async () => (await downloadCommands()).length).toBe(2);
		const commands = await downloadCommands();
		expect(commands.map((args) => args.at(-1))).toEqual([firstVideo, secondVideo]);
		for (const args of commands) expect(args).toContain("--no-playlist");
		await expect(overlay.locator("#floatingDropCount")).toHaveText("0");
		await expect(page.locator("#multipleModeSection")).toBeHidden();
	} finally {
		await app.close();
	}
});

test("collect links dropped during a manual run remain pending until the next Start", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		await overlay.locator("#floatingDropTarget").evaluate((target) => target.click());
		await page.locator("#batchUrlsInput").fill(firstVideo);
		await clearExecutedCommands(page);
		const start = page.locator("#startBatchBtn");
		await start.evaluate((button) => button.click());
		await dropLinks(overlay, [["text/plain", secondVideo]]);
		await expect(overlay.locator("#floatingDropStatus")).toHaveAttribute("data-result", "added");
		await expect(start).toBeVisible();
		await expect(page.locator("#batchUrlsInput")).toHaveValue(secondVideo);
		const scheduledUrls = await page.evaluate(() => window.__executedCommands
			.filter((args) => args.includes("-f"))
			.map((args) => args.at(-1)));
		expect(scheduledUrls).toEqual([firstVideo]);
	} finally {
		await app.close();
	}
});

test("stopping batch preparation retains its pending link for the next Start", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		await dropLinks(overlay, [["text/plain", firstVideo]]);
		await expect(overlay.locator("#floatingDropCount")).toHaveText("1");
		await overlay.locator("#floatingDropTarget").evaluate((target) => target.click());
		await expect(page.locator("#multipleModeSection")).toBeVisible();
		await clearExecutedCommands(page);
		await page.evaluate(() => { window.__mockMetadataDelay = 10000; });
		const start = page.locator("#startBatchBtn");
		await start.evaluate((button) => button.click());
		await page.waitForFunction(() => window.__executedCommands
			.some((args) => args.includes("-j")), null, { timeout: 5000 });
		await page.locator("#stopBatchBtn").evaluate((button) => button.click());
		await expect(start).toBeVisible();
		await expect(page.locator("#batchUrlsInput")).toHaveValue(firstVideo);
		expect(await page.evaluate(() => window.__executedCommands
			.filter((args) => args.includes("-f")))).toEqual([]);

		await page.evaluate(() => { delete window.__mockMetadataDelay; });
		await start.evaluate((button) => button.click());
		await expect(overlay.locator("#floatingDropCount")).toHaveText("0");
		await expect.poll(() => page.evaluate(() => window.__executedCommands
			.filter((args) => args.includes("-f"))
			.map((args) => args.at(-1)))).toEqual([firstVideo]);
	} finally {
		await app.close();
	}
});
