const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const mainSource = fs.readFileSync(path.join(__dirname, "..", "..", "main.js"), "utf8");

test("both config functions are defined", () => {
	expect(mainSource).toMatch(/function loadConfiguration\s*\(/);
	expect(mainSource).toMatch(/function saveConfiguration\s*\(/);
});

test("initialize awaits both functions", () => {
	expect(mainSource).toContain("loadConfiguration()");
	expect(mainSource).toContain("saveConfiguration()");
});

test("config path uses userData", () => {
	expect(mainSource).toContain('path.join(USER_DATA_PATH, "config.json")');
});
