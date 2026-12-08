const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("maskSecrets masks all supported proxy credential formats", () => {
	const source = fs.readFileSync(path.join(root, "main.js"), "utf8");
	const start = source.indexOf("function maskSecrets");
	expect(start).toBeGreaterThanOrEqual(0);
	const bodyStart = source.indexOf("{", start);
	const end = source.indexOf("\n}", bodyStart) + 2;
	const maskSecrets = eval(`(${source.slice(start, end)})`);

	for (const proxy of [
		"socks5://user:secret@1.2.3.4:1080",
		"socks4://u:p@h:1",
		"socks5h://u:p@h:1",
		"http://u:p@h:8080",
		"https://u:p@h:443",
		"u:p@h:1080",
	]) {
		const masked = maskSecrets(proxy);
		expect(masked).not.toContain("secret");
		expect(masked).not.toContain("u:p");
		expect(masked.includes("[credentials]@") || masked.includes("[hidden]")).toBe(true);
	}
});

test("compressor retains numbered output exhaustion handling and overwrite flag", () => {
	const source = fs.readFileSync(path.join(root, "src/compressor.js"), "utf8");
	expect(source).toContain("compression output name exhausted");
	expect(source).toMatch(/for\s*\(\s*let\s+index\s*=\s*2\s*;\s*index\s*<=\s*99\s*;/);
	expect(source).toContain("_${index}");
	expect(source).toContain('"-y"');
	expect(source).toMatch(/try\s*\{\s*outputPath\s*=\s*generateOutputPath\(/);
});

test("selective playlist stop state blocks restart until the loop finishes", () => {
	const source = fs.readFileSync(path.join(root, "src/playlist.js"), "utf8");
	expect(source).toMatch(/selectiveState:\s*\{[^}]*stopping:\s*false/s);
	expect(source).toContain("this.selectiveState.isDownloading || this.selectiveState.stopping");
	expect(source).toMatch(/this\.selectiveState\.isDownloading\s*=\s*false;\s*this\.selectiveState\.stopping\s*=\s*false;/);

	const stoppingTrueLines = source.split(/\r?\n/).filter((line) => /stopping\s*=\s*true/.test(line));
	expect(stoppingTrueLines).toHaveLength(1);
	expect(stoppingTrueLines[0]).toMatch(/if\s*\(this\.selectiveState\.isDownloading\)\s*this\.selectiveState\.stopping\s*=\s*true/);
});
