const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const isWindows = process.platform === "win32";
const projectRoot = path.resolve(__dirname, "..");

if (isWindows) {
	try {
		execFileSync("taskkill", ["/F", "/T", "/IM", "YTDownloader.exe"]);
	} catch {
		// The application may already be closed.
	}
}

fs.rmSync(path.join(projectRoot, "release"), { recursive: true, force: true });

const result = spawnSync("npx", ["electron-builder", "-w", "portable"], {
	cwd: projectRoot,
	stdio: "inherit",
	shell: isWindows,
});

process.exit(result.status ?? 1);
