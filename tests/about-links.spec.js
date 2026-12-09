import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";

const html = readFileSync(resolve(process.cwd(), "html/index.html"), "utf8");

test("About links point to this build and preserve author attribution", () => {
	expect(html).toMatch(/sourceLink[\s\S]*?openExt\("https:\/\/github\.com\/arwox-labs\/ytDownloader"\)/);
	expect(html).toMatch(/homepageLink[\s\S]*?openExt\("https:\/\/github\.com\/arwox-labs\/ytDownloader\/releases\/latest"\)/);
	expect(html).toMatch(/aboutAuthorLink[\s\S]*?openExt\("https:\/\/github\.com\/aandrew-me"\)/);
	expect(html).not.toMatch(/openExt\([^)]*(?:ytdn\.netlify\.app|github\.com\/aandrew-me\/ytDownloader)/);
});
