const { test, expect } = require("@playwright/test");
const {
	tailOf,
	fingerprint,
	isDuplicate,
	isEmptyBundle
} = require("../src/log-bundle");

test("tailOf returns a short buffer whole", () => {
	expect(tailOf(Buffer.from("abc"), 5).toString()).toBe("abc");
});

test("tailOf returns only the final bytes", () => {
	expect(tailOf(Buffer.from("abcdef"), 3).toString()).toBe("def");
});

test("fingerprint is stable for identical inputs", () => {
	const input = { journals: [{ name: "a.log", data: Buffer.from("line") }], events: "boot" };
	expect(fingerprint(input)).toBe(fingerprint(input));
});

test("fingerprint changes when a journal line changes", () => {
	const events = "boot";
	expect(fingerprint({ journals: [{ name: "a.log", data: Buffer.from("old") }], events }))
		.not.toBe(fingerprint({ journals: [{ name: "a.log", data: Buffer.from("new") }], events }));
});

test("fingerprint ignores upload and logs events", () => {
	const journals = [];
	const base = { journals, events: '{"code":"boot"}' };
	const added = { journals, events: '{"code":"boot"}\n{"code":"upload"}\n{"component":"logs"}' };
	expect(fingerprint(added)).toBe(fingerprint(base));
});

test("isDuplicate is true for a matching non-empty fingerprint", () => {
	expect(isDuplicate({ previous: "abc", current: "abc" })).toBe(true);
});

test("isDuplicate is false for empty or different fingerprints", () => {
	expect(isDuplicate({ previous: "", current: "" })).toBe(false);
	expect(isDuplicate({ previous: "abc", current: "def" })).toBe(false);
});

test("isEmptyBundle accepts one boot event and no journal bytes", () => {
	expect(isEmptyBundle({ events: '{"code":"boot"}', journals: [{ data: Buffer.alloc(0) }] })).toBe(true);
});

test("isEmptyBundle is false when a journal has bytes", () => {
	expect(isEmptyBundle({ events: '{"code":"boot"}', journals: [{ data: Buffer.from("x") }] })).toBe(false);
});

test("isEmptyBundle is false with 2 non-upload events", () => {
	expect(isEmptyBundle({ events: "boot\nready", journals: [] })).toBe(false);
});
