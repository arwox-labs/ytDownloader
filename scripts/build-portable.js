const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const isWindows = process.platform === "win32";
const projectRoot = path.resolve(__dirname, "..");
const data = {
	version: require("../package.json").version,
	commit: "unknown",
	builtAt: new Date().toISOString(),
};
try {
	data.commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: projectRoot }).toString().trim();
} catch {
	data.commit = "unknown";
}
fs.writeFileSync(path.join(projectRoot, "build-info.json"), `${JSON.stringify(data, null, 2)}\n`);
const releaseDir = path.join(projectRoot, "release");
const portableExe = "YTDownloader_Portable.exe";
const maxRetries = 10;
const retryDelay = 500;

if (isWindows) {
	try {
		execFileSync("taskkill", ["/F", "/T", "/IM", portableExe], { stdio: "ignore" });
	} catch {
		// The portable application may already be closed.
	}
	try {
		execFileSync("taskkill", ["/F", "/T", "/IM", "YTDownloader.exe"], { stdio: "ignore" });
	} catch {
		// The application may already be closed.
	}

	const waitBuffer = new Int32Array(new SharedArrayBuffer(4));
	const portablePath = path.join(releaseDir, portableExe);
	for (let attempt = 1; attempt <= maxRetries; attempt++) {
		try {
			// Check whether Windows has released the executable without modifying it.
			fs.closeSync(fs.openSync(portablePath, "r+"));
			break;
		} catch (error) {
			if (error.code === "ENOENT") break;
			if (!["EPERM", "EBUSY", "EACCES"].includes(error.code)) throw error;
			if (attempt < maxRetries) Atomics.wait(waitBuffer, 0, 0, retryDelay);
		}
	}
}

try {
	fs.rmSync(releaseDir, { recursive: true, force: true, maxRetries, retryDelay });
} catch (error) {
	if (error.code !== "EPERM" && error.code !== "EBUSY") throw error;
	const timestamp = new Date().toISOString().replaceAll(":", "-");
	fs.renameSync(releaseDir, path.join(projectRoot, `release-old-${timestamp}`));
}

const result = spawnSync("npx", ["electron-builder", "-w", "portable", "--publish=never"], {
	cwd: projectRoot,
	stdio: "inherit",
	shell: isWindows,
});

if (result.status !== 0) process.exit(result.status ?? 1);

const portablePath = path.join(releaseDir, portableExe);
const portableBytes = fs.readFileSync(portablePath);
const metadata = {
	version: data.version,
	asset: portableExe,
	sha512: require("node:crypto").createHash("sha512").update(portableBytes).digest("base64"),
	size: portableBytes.length,
	publishedAt: new Date().toISOString(),
	notes: "",
};
fs.writeFileSync(path.join(releaseDir, "latest.json"), `${JSON.stringify(metadata, null, 2)}\n`);
