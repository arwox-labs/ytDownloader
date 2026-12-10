import { test, expect } from "@playwright/test";
import { canShowWidget, trayShowAction, afterSettingsChange } from "../src/widget-visibility.js";

test.describe("widget visibility rules", () => {
	test("shows only when enabled and ready", () => {
		expect(canShowWidget({ enabled: true, ready: true })).toBe(true);
		expect(canShowWidget({ enabled: false, ready: true })).toBe(false);
	});

	test("rejects missing or non-boolean enabled and ready values", () => {
		expect(canShowWidget({ ready: true })).toBe(false);
		expect(canShowWidget({ enabled: 1, ready: true })).toBe(false);
		expect(canShowWidget({ enabled: true })).toBe(false);
		expect(canShowWidget({ enabled: true, ready: "yes" })).toBe(false);
	});

	test("does not show when hidden or quitting", () => {
		expect(canShowWidget({ enabled: true, ready: true, hidden: true })).toBe(false);
		expect(canShowWidget({ enabled: true, ready: true, quitting: true })).toBe(false);
	});

	test("tray show action restores visibility only when enabled", () => {
		expect(trayShowAction({ enabled: true })).toEqual({ allowed: true, hidden: false });
		expect(trayShowAction({ enabled: false })).toEqual({ allowed: false, hidden: true });
	});

	test("enabling restores the widget after settings change", () => {
		expect(afterSettingsChange({ hidden: true, enabled: true })).toBe(false);
	});

	test("disabling preserves current hidden state after settings change", () => {
		expect(afterSettingsChange({ hidden: true, enabled: false })).toBe(true);
		expect(afterSettingsChange({ hidden: false, enabled: false })).toBe(false);
	});
});
