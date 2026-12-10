import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

const main = readFileSync("main.js", "utf8");
const english = readFileSync("translations/en.json", "utf8");
const russian = readFileSync("translations/ru-RU.json", "utf8");

const menuStart = main.indexOf('ipcMain.on("floating-drop:menu"');
const menuEnd = main.indexOf("});", menuStart);
const menuHandler = main.slice(menuStart, menuEnd);
const trayPasteIndex = main.indexOf('i18n("pasteVideoLink")');

test("floating drop menu handler exists", () => {
	expect(menuStart).toBeGreaterThanOrEqual(0);
});

test("floating drop menu hides the widget", () => {
	expect(menuHandler).toContain('i18n("hideWidget")');
});

test("floating drop menu calls the hide function", () => {
	expect(menuHandler).toContain("hideFloatingDropWidget()");
});

test("tray show label appears before paste video link", () => {
	expect(main.indexOf('i18n("showWidget")')).toBeLessThan(trayPasteIndex);
});

test("tray show entry calls the show function before paste video link", () => {
	expect(main.indexOf("showFloatingDropWidget()")).toBeLessThan(trayPasteIndex);
});

test("show floating drop window checks widget visibility", () => {
	const start = main.indexOf("function showFloatingDropWindow(");
	const end = main.indexOf("\n}", start);
	expect(main.slice(start, end)).toContain("canShowWidget(");
});

test("floating drop settings handler calls after settings change", () => {
	const start = main.indexOf('ipcMain.handle("floating-drop:set-settings"');
	const end = main.indexOf("});", start);
	expect(main.slice(start, end)).toContain("afterSettingsChange(");
});

test("English translations include hide widget", () => {
	expect(english).toContain('"hideWidget"');
});

test("English translations include show widget", () => {
	expect(english).toContain('"showWidget"');
});

test("Russian translations include hide widget", () => {
	expect(russian).toContain('"hideWidget"');
});

test("Russian translations include show widget", () => {
	expect(russian).toContain('"showWidget"');
});
