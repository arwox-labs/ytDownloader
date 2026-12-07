import { createRequire } from "node:module";
import { test, expect } from "@playwright/test";

const require = createRequire(import.meta.url);
const { classifyIncident, compareVersions } = require("../src/incident-rules.js");

test.describe("Incident rules", () => {
	test("classifies a nonzero exit as a failure", () => {
		expect(classifyIncident({ code: 1 })).toEqual({ incident: true, reason: "failure" });
	});

	test("classifies a successful exit as ok", () => {
		expect(classifyIncident({ code: 0 })).toEqual({ incident: false, reason: "ok" });
	});

	test("classifies an explicitly cancelled failure as cancelled", () => {
		expect(classifyIncident({ code: 1, isCancelled: true })).toEqual({ incident: false, reason: "cancelled" });
	});

	test("classifies the cancelled exit code as cancelled", () => {
		expect(classifyIncident({ code: -3 })).toEqual({ incident: false, reason: "cancelled" });
	});

	test("classifies an exit while quitting as quitting", () => {
		expect(classifyIncident({ code: 1, isQuitting: true })).toEqual({ incident: false, reason: "quitting" });
	});

	test("compares numeric version parts", () => {
		expect(compareVersions("4.2.1", "4.2.0")).toBe(1);
		expect(compareVersions("4.2.1", "4.2.1")).toBe(0);
		expect(compareVersions("4.1.9", "4.2.0")).toBe(-1);
	});
});
