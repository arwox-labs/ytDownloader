const path = require("path");
const { app } = require("electron");

const UPDATE_URL = "https://api.github.com/repos/arwox-labs/ytDownloader/releases?per_page=20";

async function runSmoke({ argv }, dependencies = {}) {
	const smokeApp = dependencies.app || app;
	const fetchRelease = dependencies.fetchRelease || require("./release-check").fetchRelease;
	const arg = (argv || []).find((item) => item.startsWith("--smoke-file="));
	const outputPath = arg ? arg.slice("--smoke-file=".length) : path.join(smokeApp.getPath("temp"), "ytdownloader-smoke.json");
	const logArg = (argv || []).find((item) => item.startsWith("--log-file="));
	const report = {
		ts: new Date().toISOString(),
		version: smokeApp.getVersion(),
		packaged: smokeApp.isPackaged,
		platform: process.platform,
		arch: process.arch,
		execPath: process.execPath,
		portableEnv: process.env.PORTABLE_EXECUTABLE_FILE || null,
		logFile: logArg ? logArg.slice("--log-file=".length) : null,
	};

	try {
		if (dependencies.checkUpdate) {
			try {
				report.checkUpdate = await dependencies.checkUpdate();
			} catch (error) {
				report.checkError = error.message;
			}
		}
		report.update = await fetchRelease({ url: UPDATE_URL, version: smokeApp.getVersion() });
		report.ok = Boolean(report.update && report.update.ok);
	} catch (error) {
		report.ok = false;
		report.error = error.message;
		report.stack = error.stack;
	}

	const json = JSON.stringify(report);
	await require("fs").promises.writeFile(outputPath, json, "utf8");
	console.log(`SMOKE: ${outputPath}`);
	console.log(`SMOKE_JSON: ${json}`);
	smokeApp.exit(report.ok ? 0 : 1);
	return report;
}

module.exports = { runSmoke };
