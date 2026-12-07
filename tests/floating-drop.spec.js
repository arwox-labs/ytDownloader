const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { launchApp, clearExecutedCommands } = require("./helpers/electronApp");

const tapBasket = async (overlay) => {
	for (let i = 0; i < 2; i += 1) {
		await overlay.locator(".basket").evaluate((element) => {
			element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, screenX: 10, screenY: 10 }));
			element.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, screenX: 10, screenY: 10 }));
		});
	}
};

const firstVideo = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const secondVideo = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";

test("send logs returns structured result", async () => {
	const { app, page } = await launchApp();
	try {
		await app.evaluate(() => {
			global.fetch = async () => { throw new Error("offline test"); };
		});
		const result = await page.evaluate(() => window.electronAPI.ipcRenderer.invoke("logs:send"));
		expect(result).toEqual(expect.objectContaining({ ok: expect.any(Boolean) }));
	} finally {
		await app.close();
	}
});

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
	await expect(overlay.locator(".basket")).toBeAttached();
	return overlay;
}

async function dropLinks(overlay, links) {
	await overlay.locator(".basket").evaluate((target, payloads) => {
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
		const count = overlay.locator("#fdNumber");
		const icon = overlay.locator("#fdIcon");
		await expect(count).toHaveText("0");
		const opacity = await overlay.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--basket-opacity").trim());
		expect(opacity).toBe("0.6");

		await dropLinks(overlay, [["text/uri-list", firstVideo + "&list=PL123456789"]]);
		await expect(count).toHaveText("1");
		await expect(icon.locator('svg circle[fill="#22c55e"]')).toBeAttached();

		await dropLinks(overlay, [["text/plain", "https://youtu.be/dQw4w9WgXcQ"]]);
		await expect(icon.locator('svg rect[stroke="#fbbf24"], svg g[stroke="#fbbf24"] > rect').first()).toBeAttached();
		await expect(count).toHaveText("1");

		await dropLinks(overlay, [["text/plain", "URL: " + firstVideo + " URL: " + secondVideo]]);
		await expect(icon.locator('svg path[fill="#ef4444"]')).toBeAttached();
		await expect(count).toHaveText("1");

		await dropLinks(overlay, [["text/plain", secondVideo]]);
		await expect(count).toHaveText("2");
		await tapBasket(overlay);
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
		const downloadCommands = () => page.evaluate(() => window.__executedCommands
			.filter((args) => args.includes("-f")));
		await dropLinks(overlay, [["text/uri-list", firstVideo + "&list=PL123456789"]]);
		await expect.poll(async () => (await downloadCommands()).length).toBe(1);
		await dropLinks(overlay, [["text/plain", "https://youtu.be/dQw4w9WgXcQ"]]);
		await dropLinks(overlay, [["text/plain", secondVideo]]);
		await expect.poll(async () => (await downloadCommands()).length).toBe(2);
		const commands = await downloadCommands();
		expect(commands.map((args) => args.at(-1))).toEqual([firstVideo, secondVideo]);
		for (const args of commands) expect(args).toContain("--no-playlist");
		await expect(overlay.locator("#fdNumber")).toHaveText("0");
		await expect(page.locator("#multipleModeSection")).toBeHidden();
	} finally {
		await app.close();
	}
});

test("widget ignores a single click and opens the main window on double click", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		await overlay.locator(".basket").evaluate((element) => {
			element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, screenX: 10, screenY: 10 }));
			element.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, screenX: 10, screenY: 10 }));
		});
		await expect(page.locator("#multipleModeSection")).toBeHidden({ timeout: 500 });
		await tapBasket(overlay);
		await expect(page.locator("#multipleModeSection")).toBeVisible();
	} finally {
		await app.close();
	}
});

test("widget prevents the default right click and asks for the native menu", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		const prevented = await overlay.locator(".basket").evaluate((element) => {
			const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
			element.dispatchEvent(event);
			return event.defaultPrevented;
		});
		expect(prevented).toBe(true);
	} finally {
		await app.close();
	}
});

test("widget styles have rounded corners and no box shadow", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		const styles = await overlay.evaluate(() => {
			const basket = document.querySelector(".basket");
			const computed = getComputedStyle(basket);
			return { boxShadow: computed.boxShadow, borderRadius: computed.borderRadius };
		});
		expect(styles.boxShadow).toBe("none");
		expect(styles.borderRadius).toBe("12px");
	} finally {
		await app.close();
	}
});

test("widget uses pointer dragging instead of a native drag region", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		const appRegion = await overlay.evaluate(() => getComputedStyle(document.querySelector(".basket")).webkitAppRegion);
		expect(appRegion).toBe("no-drag");
	} finally {
		await app.close();
	}
});

test("clipboard link is added to the basket automatically", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await app.evaluate(({ clipboard }) => clipboard.clear());
		const overlay = await openFloatingDrop(app, page, true);
		const downloads = page.locator("#list > .item");
		await page.evaluate(() => { window.__mockStayInProgress = true; });
		await expect(downloads).toHaveCount(0);

		await app.evaluate(({ clipboard }) => clipboard.writeText("https://www.youtube.com/watch?v=clipTest001"));

		await expect(downloads.locator('button[id$="_close"]')).toBeAttached({ timeout: 5000 });
		await expect(downloads).toHaveCount(1);
		await expect(overlay.locator("#fdNumber")).toHaveText("50%");
	} finally {
		await app.close();
	}
});

test("widget waiting counter grows after clipboard add", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await app.evaluate(({ clipboard }) => clipboard.clear());
		const overlay = await openFloatingDrop(app, page, true);
		await page.evaluate(() => { window.__mockStayInProgress = true; });
		const waiting = overlay.locator("#fdWaiting b");

		await app.evaluate(({ clipboard }) => clipboard.writeText("https://youtu.be/clipCnt00001"));

		await expect(waiting).not.toHaveText("0", { timeout: 8000 });
		await expect(waiting).not.toHaveText("—");
	} finally {
		await app.close();
	}
});

test("widget applies scale from settings", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await openFloatingDrop(app, page, false);
		const scale = await app.evaluate(async ({ BrowserWindow }) => {
			const window = BrowserWindow.getAllWindows().find((candidate) => candidate.webContents.getURL().includes("floating-drop"));
			return window.webContents.executeJavaScript("document.documentElement.style.getPropertyValue('--fd-scale')");
		});
		const numericScale = Number.parseFloat(scale);
		expect(numericScale).toBeGreaterThanOrEqual(0.8);
		expect(numericScale).toBeLessThanOrEqual(1.6);
		expect(scale).toBe("1");
	} finally {
		await app.close();
	}
});

test("clipboard strategy writes health score", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await app.evaluate(({ clipboard }) => clipboard.clear());
		await openFloatingDrop(app, page, true);
		await app.evaluate(({ clipboard }) => clipboard.writeText("https://youtu.be/clipStrat001"));
		const userData = await app.evaluate(({ app }) => app.getPath("userData"));
		const logPath = path.join(userData, "clipboard.log");
		const deadline = Date.now() + 8000;
		let log = "";
		while (Date.now() < deadline) {
			log = fs.readFileSync(logPath, "utf8");
			if (log.includes("strategy=")) break;
			await page.waitForTimeout(250);
		}
		log = fs.readFileSync(logPath, "utf8");
		const logTail = log.slice(-300);
		expect(logTail, logTail).toContain("strategy=");
	} finally {
		await app.close();
	}
});

test("copied link twice adds one download", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await app.evaluate(({ clipboard }) => clipboard.clear());
		await openFloatingDrop(app, page, true);
		await page.evaluate(() => { window.__mockStayInProgress = true; });
		const downloadButtons = page.locator('#list > .item [id$="_close"]');

		await app.evaluate(({ clipboard }) => clipboard.writeText("https://youtu.be/clipDup0001"));
		await page.waitForTimeout(1200);
		await app.evaluate(({ clipboard }) => clipboard.writeText("https://youtu.be/clipDup0001"));

		await expect(downloadButtons.first()).toBeAttached({ timeout: 5000 });
		// Let the clipboard watcher poll again after the second write.
		await page.waitForTimeout(1200);
		expect(await downloadButtons.count()).toBe(1);
	} finally {
		await app.close();
	}
});

test("short youtube link from clipboard is accepted", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await app.evaluate(({ clipboard }) => clipboard.clear());
		await openFloatingDrop(app, page, true);
		await page.evaluate(() => { window.__mockStayInProgress = true; });

		await app.evaluate(({ clipboard }) => clipboard.writeText("https://youtu.be/clipShort02?t=15"));

		await expect(page.locator('#list > .item [id$="_close"]')).toBeAttached({ timeout: 5000 });
	} finally {
		await app.close();
	}
});

test("plain clipboard text is ignored", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		await app.evaluate(({ clipboard }) => clipboard.clear());
		await openFloatingDrop(app, page, true);

		await app.evaluate(({ clipboard }) => clipboard.writeText("просто текст, не ссылка"));
		await page.waitForTimeout(2000);

		await expect(page.locator("#list > .item")).toHaveCount(0);
	} finally {
		await app.close();
	}
});

test("collect links dropped during a manual run remain pending until the next Start", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, false);
		await tapBasket(overlay);
		await page.locator("#batchUrlsInput").fill(firstVideo);
		await clearExecutedCommands(page);
		const start = page.locator("#startBatchBtn");
		await start.evaluate((button) => button.click());
		await dropLinks(overlay, [["text/plain", secondVideo]]);
		await expect(overlay.locator('#fdIcon svg circle[fill="#22c55e"]')).toBeAttached();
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
		await expect(overlay.locator("#fdNumber")).toHaveText("1");
		await tapBasket(overlay);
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
		await expect(overlay.locator("#fdNumber")).toHaveText("0");
		await expect.poll(() => page.evaluate(() => window.__executedCommands
			.filter((args) => args.includes("-f"))
			.map((args) => args.at(-1)))).toEqual([firstVideo]);
	} finally {
		await app.close();
	}
});

test("cancelling a download resets the basket indicator", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, true);
		await page.evaluate(() => { window.__mockStayInProgress = true; });
		await dropLinks(overlay, [["text/plain", firstVideo]]);
		await expect(page.locator('button[id$="_close"]')).toBeAttached();
		await expect(overlay.locator("#fdNumber")).toHaveText("50%");

		await page.evaluate(() => window.electronAPI.ipcRenderer.send("floating-drop:progress", {
			percent: 42, speed: "2.4M", done: false,
		}));
		await expect(overlay.locator("#fdNumber")).toHaveText("42%");

		await page.evaluate(() => {
			const btn = document.querySelector('[id$="_close"]');
			if (btn) btn.click();
		});
		await expect(overlay.locator("#fdNumber")).toHaveText("0");
		await expect.poll(() => overlay.locator("#fdFill").evaluate(
			(fill) => getComputedStyle(fill).width,
		)).toBe("0px");
	} finally {
		await app.close();
	}
});

test("basket shows queue counters and clears them", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const overlay = await openFloatingDrop(app, page, true);
		const waiting = overlay.locator("#fdWaiting b");
		const active = overlay.locator("#fdActive b");
		const done = overlay.locator("#fdDone b");
		const showNonzeroCounters = async () => {
			await page.evaluate(() => window.electronAPI.ipcRenderer.send("floating-drop:queue", {
				waiting: 3, active: 2, done: 1,
			}));
			await expect(waiting).toHaveText("3");
			await expect(active).toHaveText("2");
			await expect(done).toHaveText("1");
		};

		await showNonzeroCounters();
		await page.evaluate(() => window.electronAPI.ipcRenderer.send("floating-drop:queue", {
			waiting: 0, active: 0, done: 0,
		}));
		await expect(waiting).toHaveText("0");
		await expect(active).toHaveText("0");
		await expect(done).toHaveText("0");

		await showNonzeroCounters();
		await page.evaluate(() => window.electronAPI.ipcRenderer.send("floating-drop:queue", {
			waiting: -5, active: "x", done: null,
		}));
		await expect(waiting).toHaveText("0");
		await expect(active).toHaveText("0");
		await expect(done).toHaveText("0");
	} finally {
		await app.close();
	}
});

test("basket overall progress is monotonic", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const progress = await page.evaluate(() => {
			const app = window.app;
			app.state.downloadedItems = new Set(["a", "b"]);
			app.state.basketBaseDone = 0;
			app.state.basketPercents = new Map([["c", 40]]);
			app.state.currentDownloads = 1;
			app.state.downloadQueue = [{}];
			app.state.basketSent = 0;
			app._sendBasketProgress();
			const first = app.state.basketSent;

			app.state.basketPercents = new Map([["c", 90]]);
			app._sendBasketProgress();
			const second = app.state.basketSent;

			app.state.currentDownloads = 0;
			app.state.downloadQueue = [];
			app._sendBasketProgress();
			const third = app.state.basketSent;

			app._sendBasketProgress(true);
			return { first, second, third, reset: app.state.basketSent };
		});

		expect(progress.first).toBeGreaterThan(0);
		expect(progress.first).toBeLessThanOrEqual(100);
		expect(progress.second).toBeGreaterThanOrEqual(progress.first);
		expect(progress.third).toBe(100);
		expect(progress.reset).toBe(0);
	} finally {
		await app.close();
	}
});

test("already downloaded file blocks duplicate", async () => {
	const { app, page } = await launchApp({ downloadPath: tmpdir() });
	try {
		const results = await page.evaluate(async () => {
			const filePath = "/tmp/ytdn-dup-" + Date.now() + ".mp4";
			await window.electronAPI.fs.promises.writeFile(filePath, "test");
			try {
				if (window.electronAPI.fs.existsSync(filePath) !== true) {
					throw new Error(`Test file was not created: ${filePath}`);
				}
				const historyEntry = await window.electronAPI.ipcRenderer.invoke("add-to-history", {
					title: "t",
					url: "https://www.youtube.com/watch?v=dupCheck011",
					filename: filePath.split("/").at(-1),
					filePath,
				});
				if (!historyEntry?.filePath) throw new Error("History entry was not saved");
				const first = await app._addFloatingDrop("https://youtu.be/dupCheck011", false);
				const second = await app._addFloatingDrop("https://youtu.be/dupCheck011", false);
				if (window.electronAPI.fs.existsSync(filePath)) {
					await window.electronAPI.fs.promises.unlink(filePath);
				}
				const afterRemoval = await app._addFloatingDrop("https://youtu.be/dupCheck011", false);
				return { first, second, afterRemoval };
			} finally {
				if (window.electronAPI.fs.existsSync(filePath)) {
					await window.electronAPI.fs.promises.unlink(filePath);
				}
			}
		});

		expect(results.first).toBe(false);
		expect(results.second).toBe(false);
		expect(results.afterRemoval).not.toBe(false);
	} finally {
		await app.close();
	}
});
