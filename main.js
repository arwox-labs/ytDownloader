const {
	app,
	BrowserWindow,
	nativeImage,
	dialog,
	ipcMain,
	shell,
	Tray,
	Menu,
	clipboard,
	session,
	globalShortcut,
	screen,
} = require("electron");
const fs = require("fs").promises;
const { appendFileSync, copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } = require("fs");
const { once } = require("node:events");
const { finished } = require("node:stream/promises");
const path = require("path");
const crypto = require("crypto");
const DownloadHistory = require("./src/history");
const { chooseAdoptTarget } = require("./src/adopt-decision");
const queueStore = require("./src/queue-store");
const { classifyIncident } = require("./src/incident-rules");
const { platform, homedir } = require("os");
const { spawn, execFileSync } = require("node:child_process");
const https = require("node:https");
const { autoUpdater } = require("electron-updater");

const LOG_ARCHIVE_MAX_BYTES = 1024 * 1024;
const installPathFile = path.join(app.getPath("userData"), "install-path.txt");
const realExecutable = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;

function adoptDesktopCopy() {
	try {
		if (!app.isPackaged) {
			writeMainLog("adopt: skip not-packaged");
			return false;
		}
		let desktopFiles;
		try {
			desktopFiles = require("fs").readdirSync(app.getPath("desktop"));
		} catch (error) {
			writeMainLog("adopt: error " + (error?.message || String(error)));
			return false;
		}
		let storedPath = null;
		try { storedPath = readFileSync(installPathFile, "utf8").trim() || null; } catch (_) {}
		const plan = chooseAdoptTarget({ currentExe: realExecutable(), desktopPath: app.getPath("desktop"), desktopFiles, storedPath });
		writeMainLog(`adopt: plan action=${plan.action} reason=${plan.reason || ""} target=${plan.target || ""} files=${desktopFiles.length}`);
		if (plan.action !== "copy") return false;
		const target = plan.target;
		try {
			copyFileSync(realExecutable(), target);
		} catch (_) {
			try { writeFileSync(target + ".new", readFileSync(realExecutable())); } catch (error) {
				writeMainLog("adopt: error " + (error?.message || String(error)));
				return false;
			}
			writeMainLog("adopt: busy target=" + target);
			return false;
		}
		writeFileSync(installPathFile, target);
		const child = spawn(target, [], { detached: true, stdio: "ignore" });
		child.unref();
		writeMainLog("adopt: ok target=" + target);
		app.quit();
		return true;
	} catch (error) {
		writeMainLog("adopt: error " + (error?.message || String(error)));
		return false;
	}
}

function crc32(buffer) {
	if (!crc32.table) {
		crc32.table = Array.from({ length: 256 }, (_, value) => {
			let crc = value;
			for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
			return crc >>> 0;
		});
	}
	let crc = 0xffffffff;
	for (const byte of buffer) crc = crc32.table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

function makeStoredZip(files) {
	const local = [];
	const central = [];
	let offset = 0;
	for (const file of files) {
		const name = Buffer.from(file.name, "utf8");
		const data = file.data;
		const crc = crc32(data);
		const header = Buffer.alloc(30);
		header.writeUInt32LE(0x04034b50, 0);
		header.writeUInt16LE(20, 4);
		header.writeUInt16LE(0x0800, 6);
		header.writeUInt16LE(0, 8);
		header.writeUInt32LE(crc, 14);
		header.writeUInt32LE(data.length, 18);
		header.writeUInt32LE(data.length, 22);
		header.writeUInt16LE(name.length, 26);
		local.push(header, name, data);
		const entry = Buffer.alloc(46);
		entry.writeUInt32LE(0x02014b50, 0);
		entry.writeUInt16LE(20, 4);
		entry.writeUInt16LE(20, 6);
		entry.writeUInt16LE(0x0800, 8);
		entry.writeUInt16LE(0, 10);
		entry.writeUInt32LE(crc, 16);
		entry.writeUInt32LE(data.length, 20);
		entry.writeUInt32LE(data.length, 24);
		entry.writeUInt16LE(name.length, 28);
		entry.writeUInt32LE(offset, 42);
		central.push(entry, name);
		offset += header.length + name.length + data.length;
	}
	const centralSize = central.reduce((sum, item) => sum + item.length, 0);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(files.length, 8);
	end.writeUInt16LE(files.length, 10);
	end.writeUInt32LE(centralSize, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...local, ...central, end]);
}

async function buildLogArchive() {
	const logDir = path.join(app.getPath("userData"), "logs");
	let files = [];
	try {
		files = (await fs.readdir(logDir)).filter((name) => /^events-.*\.jsonl$/.test(name)).sort().reverse();
	} catch (_) {}
	let remaining = 512 * 1024;
	const chunks = [];
	for (const name of files) {
		if (remaining <= 0) break;
		try {
			const content = await fs.readFile(path.join(logDir, name));
			const tail = content.subarray(Math.max(0, content.length - remaining));
			chunks.unshift(tail);
			remaining -= tail.length;
		} catch (_) {}
	}
	const events = Buffer.concat(chunks).toString("utf8");
	const archiveFiles = [
		{ name: "main.log", filePath: path.join(app.getPath("userData"), "main.log"), limit: 512 * 1024 },
		{ name: "clipboard.log", filePath: path.join(app.getPath("userData"), "clipboard.log"), limit: 256 * 1024 },
		{ name: "ytdlp.log", filePath: path.join(app.getPath("downloads"), "ytdlp.log"), limit: 256 * 1024 },
	];
	const journalEntries = [];
	for (const file of archiveFiles) {
		try {
			const content = await fs.readFile(file.filePath);
			journalEntries.push({ name: file.name, data: content.subarray(Math.max(0, content.length - file.limit)) });
		} catch (_) {}
	}
	const eventLines = events.split(/\r?\n/).filter(Boolean);
	const reportId = crypto.randomUUID();
	const names = ["manifest.json", "events.jsonl", ...journalEntries.map((entry) => entry.name)];
	const manifest = {
		appVersion: app.getVersion(),
		platform: process.platform,
		mode: appState.config.logMode === "debug" ? "debug" : "simple",
		generatedAt: new Date().toISOString(),
		reportId,
		events: eventLines.length,
		files: names,
	};
	const archive = makeStoredZip([
		{ name: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2)) },
		{ name: "events.jsonl", data: Buffer.from(events) },
		...journalEntries,
	]);
	archive.reportId = reportId;
	return archive;
}

async function sendLogArchive() {
	try {
		const archive = await buildLogArchive();
		const id = archive.reportId;
		if (archive.length > LOG_ARCHIVE_MAX_BYTES) return { ok: false, error: "archive too large" };
		const url = appState.config.logUploadUrl || "https://logs.b244.ru/upload";
		for (let attempt = 1; attempt <= 3; attempt++) {
			let response;
			try {
				response = await fetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/zip", "X-Report-Id": id },
					body: archive,
					signal: AbortSignal.timeout(30000),
				});
				appendEventLog({ component: "logs", level: "info", op: "upload", code: response.status, attempt });
				if (response.ok) {
					const body = await response.json();
					return { ok: true, id: body?.id || "" };
				}
				if (response.status < 500 && response.status !== 429) return { ok: false, error: `upload rejected (${response.status})` };
			} catch (error) {
				appendEventLog({ component: "logs", level: "info", op: "upload", code: "network", attempt });
				if (attempt === 3) return { ok: false, error: error?.message || "upload failed" };
			}
			if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
		}
		return { ok: false, error: "upload failed" };
	} catch (error) {
		return { ok: false, error: error?.message || "could not build archive" };
	}
}

let buildInfo = null;
try {
	buildInfo = require("./build-info.json");
} catch (_) {
	buildInfo = null;
}

process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = "true";

if (process.platform === "darwin") {
	const userDenoBin = path.join(homedir(), ".deno", "bin");
	const macPaths = ["/opt/homebrew/bin", "/opt/homebrew/sbin", "/usr/local/bin", "/usr/local/sbin", userDenoBin];
	const current = (process.env.PATH || "").split(":");
	process.env.PATH = [...new Set([...macPaths, ...current])].filter(Boolean).join(":");
}

const isTestEnv = process.env.NODE_ENV === "test" || process.argv.includes("--is-test") || process.env.YTDOWNLOADER_TEST === "true";

if (isTestEnv) {
	app.commandLine.appendSwitch("disable-renderer-backgrounding");
	app.commandLine.appendSwitch("disable-background-timer-throttling");
	app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
	app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
}

const USER_DATA_PATH = app.getPath("userData");
let resolvedFfmpegDir = "";
let resolvedFfmpegExe = "";
let resolvedFfprobeExe = "";
let resolvedFfmpegVersion = "";
let LOG_FILE_PATH = path.join(USER_DATA_PATH, "main.log");
let logPathFallbackAttempted = false;
const BOOT_TIME = Date.now();
const mainEvents = [];

function appendEventLog({ component, level = "info", code = "", op = "", attempt = 0, durationMs = 0, message = "" }) {
	try {
		const mode = appState.config.logMode === "debug" ? "debug" : "simple";
		const entry = {
			ts: new Date().toISOString(),
			pid: process.pid,
			level: sanitizeEventValue(level),
			component: sanitizeEventValue(component),
			code: sanitizeEventValue(code),
			op: sanitizeEventValue(op),
			attempt: Number(attempt) || 0,
			durationMs: Number(durationMs) || 0,
			message: sanitizeEventValue(message),
			mode,
			version: app.getVersion(),
			platform: process.platform,
		};
		const line = JSON.stringify(entry) + "\n";
		const logDir = path.join(app.getPath("userData"), "logs");
		const currentPath = path.join(logDir, "events-1.jsonl");
		mkdirSync(logDir, { recursive: true });
		if (existsSync(currentPath)) {
			const stats = statSync(currentPath);
			const lineCount = readFileSync(currentPath, "utf8").split("\n").filter(Boolean).length;
			if (stats.size + Buffer.byteLength(line) > 256 * 1024 || lineCount + 1 > 1000) {
				const previousPath = path.join(logDir, "events-2.jsonl");
				if (existsSync(previousPath)) unlinkSync(previousPath);
				renameSync(currentPath, previousPath);
			}
		}
		appendFileSync(currentPath, line);
		mainEvents.push(entry);
		if (mainEvents.length > 500) mainEvents.shift();
		appState.mainWindow?.webContents.send("main-event-entry", entry);
	} catch (_) {
		// Event logging must not interrupt the app.
	}
}

function writeMainLog(line) {
	try {
		appendFileSync(LOG_FILE_PATH, new Date().toISOString() + " " + line + "\n");
	} catch (_) {
		if (logPathFallbackAttempted) return;
		logPathFallbackAttempted = true;
		LOG_FILE_PATH = path.join(path.dirname(process.execPath), "main.log");
		try {
			appendFileSync(LOG_FILE_PATH, new Date().toISOString() + " " + line + "\n");
		} catch (_) {
			// Startup logging must not interrupt the app.
		}
	}
}
process.on("uncaughtException", (error) => {
	try {
		writeMainLog("fatal uncaught: " + (error && error.stack || error));
		appendEventLog({ component: "crash", level: "error", op: "uncaught", message: String(error && error.message || error) });
	} catch (_) {
		// Crash logging must not interrupt the app.
	}
});
process.on("unhandledRejection", (reason) => {
	try {
		writeMainLog("fatal rejection: " + (reason && reason.stack || reason));
		appendEventLog({ component: "crash", level: "error", op: "rejection", message: String(reason && reason.message || reason) });
	} catch (_) {
		// Crash logging must not interrupt the app.
	}
});
writeMainLog("boot pid=" + process.pid + " argv=" + process.argv.slice(1).join(" ") + " version=" + app.getVersion() + " userData=" + USER_DATA_PATH);

function resolveFfmpegDir() {
 const ffmpegName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
 const ffprobeName = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
	const probes = [];
	if (process.env.YTDOWNLOADER_FFMPEG_PATH) {
		const envPath = process.env.YTDOWNLOADER_FFMPEG_PATH;
  probes.push(envPath.toLowerCase().endsWith("ffmpeg.exe") || envPath.toLowerCase().endsWith("ffmpeg") ? path.dirname(envPath) : envPath);
	}
	probes.push(
		path.join(process.resourcesPath, "ffmpeg", "bin"),
		path.join(__dirname, "ffmpeg", "bin"),
		path.join(USER_DATA_PATH, "ffmpeg", "bin"),
	);
 const candidates = [...new Set(probes)];
	try {
		const found = execFileSync(process.platform === "win32" ? "where" : "which", ["ffmpeg"], { encoding: "utf8" }).split(/\r?\n/)[0].trim();
  if (found) candidates.push(path.dirname(found));
 } catch (_) {}
 for (const dirname of [...new Set(candidates)]) {
  const ffmpegExe = path.join(dirname, ffmpegName);
  const ffprobeExe = path.join(dirname, ffprobeName);
  const hasFfmpeg = existsSync(ffmpegExe);
  const hasFfprobe = existsSync(ffprobeExe);
  writeMainLog("ffmpeg-probe: " + dirname + " ffmpeg=" + hasFfmpeg + " ffprobe=" + hasFfprobe);
  if (!hasFfmpeg || !hasFfprobe) continue;
  try {
   const version = execFileSync(ffmpegExe, ["-version"], { encoding: "utf8", timeout: 5000 }).split(/\r?\n/)[0];
   resolvedFfmpegExe = ffmpegExe;
   resolvedFfprobeExe = ffprobeExe;
   resolvedFfmpegVersion = version;
   return dirname;
  } catch (error) {
   writeMainLog("ffmpeg-verify: " + ffmpegExe + " error=" + String(error.message || error));
  }
 }
 return "";
}

function downloadFfmpegBuild() {
 if (process.platform !== "win32") return Promise.resolve(false);
	const url = "https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip";
	const targetDir = path.join(USER_DATA_PATH, "ffmpeg", "bin");
	const archive = path.join(USER_DATA_PATH, "ffmpeg-build.zip");
 writeMainLog("ffmpeg-download: start path=" + targetDir);
	const fetch = (address, redirects, callback) => {
		if (redirects > 10) return callback.apply(null, [new Error("Too many redirects")]);
		https.get(address, (response) => {
			if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
				response.resume();
				return fetch(new URL(response.headers.location, address).toString(), redirects + 1, callback);
			}
			if (response.statusCode !== 200) {
				response.resume();
				return callback.apply(null, [new Error("HTTP " + response.statusCode)]);
			}
			const output = require("node:fs").createWriteStream(archive);
			response.pipe(output);
			output.on("finish", () => output.close(() => callback.apply(null, [])));
			output.on("error", (error) => callback.apply(null, [error]));
		}).on("error", (error) => callback.apply(null, [error]));
	};
 const completion = { done: null };
 return new Promise((resolve) => {
  completion.done = resolve;
  fetch(url, 0, (downloadError) => {
  if (downloadError) {
   writeMainLog("ffmpeg-download: error " + String(downloadError.message || downloadError));
   return completion.done(false);
  }
  fs.mkdir(targetDir, { recursive: true }).then(() => {
			const command = "Expand-Archive -LiteralPath '" + archive.replaceAll("'", "''") + "' -DestinationPath '" + targetDir.replaceAll("'", "''") + "' -Force; $root = Get-ChildItem -LiteralPath '" + targetDir.replaceAll("'", "''") + "' -Directory | Select-Object -First 1; Copy-Item (Join-Path $root.FullName 'bin\\ffmpeg.exe') '" + path.join(targetDir, "ffmpeg.exe") + "' -Force; Copy-Item (Join-Path $root.FullName 'bin\\ffprobe.exe') '" + path.join(targetDir, "ffprobe.exe") + "' -Force; Remove-Item -LiteralPath $root.FullName -Recurse -Force";
			require("node:child_process").execFile("powershell.exe", ["-NoProfile", "-Command", command], (error) => {
    if (error) {
     writeMainLog("ffmpeg-download: error " + String(error.message || error));
     return completion.done(false);
    }
    writeMainLog("ffmpeg-download: ok path=" + targetDir);
    completion.done(true);
			});
  }).catch((error) => {
   writeMainLog("ffmpeg-download: error " + String(error.message || error));
   completion.done(false);
  });
  });
 });
}

async function initializeFfmpeg() {
 resolvedFfmpegDir = resolveFfmpegDir();
 if (!resolvedFfmpegDir && process.platform === "win32") {
  if (await downloadFfmpegBuild()) resolvedFfmpegDir = resolveFfmpegDir();
 }
 process.env.YTDOWNLOADER_RESOLVED_FFMPEG_PATH = resolvedFfmpegDir;
 process.env.YTDOWNLOADER_FFMPEG_EXE = resolvedFfmpegExe;
 process.env.YTDOWNLOADER_FFPROBE_EXE = resolvedFfprobeExe;
 process.env.YTDOWNLOADER_FFMPEG_VERSION = resolvedFfmpegVersion;
 const ytdlpPath = process.env.YTDOWNLOADER_YTDLP_PATH || process.env.YTDLP_PATH || "";
 const ytdlpOk = Boolean(ytdlpPath && existsSync(ytdlpPath));
 writeMainLog("preflight: ffmpeg=" + (resolvedFfmpegExe ? "ok" : "missing") + " ffprobe=" + (resolvedFfprobeExe ? "ok" : "missing") + " ytdlp=" + (ytdlpOk ? "ok" : "missing") + " platform=" + process.platform + " arch=" + process.arch + " version=" + app.getVersion());
	const binaries = {
		ffmpegPath: resolvedFfmpegDir,
		ffmpegExe: resolvedFfmpegExe,
		ffprobeExe: resolvedFfprobeExe,
		ffmpegVersion: resolvedFfmpegVersion,
	};
	await Promise.resolve();
	const win = appState.mainWindow;
	if (win && !win.isDestroyed()) {
		win.webContents.executeJavaScript("if (window.AppBinaries) Object.assign(window.AppBinaries, " + JSON.stringify(binaries) + ")").catch(() => {});
		win.webContents.send("binaries:ready", binaries);
	}
}
const ffmpegInitialization = initializeFfmpeg();
const CONFIG_FILE_PATH = path.join(USER_DATA_PATH, "config.json");
const FLOATING_DROP_SIZE = { width: 108, height: 64 };
const FLOATING_DROP_RESULTS = new Set(["added", "duplicate", "invalid"]);

const mainLogs = [];
const origMainConsole = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };

function maskSecrets(value) {
	return String(value ?? "")
		.replace(/\b(socks4|socks5|socks5h|https?):\/\/[^\s/@:]+:[^\s/@]+@/gi, "$1://[credentials]@")
		.replace(/(^|[\s"'=])[^\s/@:]+:[^\s/@]+@/g, "$1[credentials]@")
		.replace(/--proxy\s+\S+/g, "--proxy [hidden]");
}

function sanitizeEventValue(value) {
	return maskSecrets(String(value ?? ""))
		.replace(/https?:\/\/\S+/g, "[url]")
		.replace(/[A-Za-z]:\\[^\s"]+/g, "[path]")
		.replace(/(?:[\w.-]+\/)+[\w.-]+/g, "[path]")
		.slice(0, 512);
}

function formatMainLogArg(arg) {
	if (arg instanceof Error) {
		return arg.stack || `${arg.name}: ${arg.message}`;
	}
	if (typeof arg === "object" && arg !== null) {
		try {
			const str = JSON.stringify(arg);
			return str.length > 1500 ? str.slice(0, 1500) + "... [truncated]" : str;
		} catch (_) {
			return String(arg);
		}
	}
	if (typeof arg === "string") {
		return arg.length > 2000 ? arg.slice(0, 2000) + "... [truncated]" : arg;
	}
	return String(arg);
}
["log", "info", "warn", "error", "debug"].forEach((level) => {
	console[level] = (...args) => {
		origMainConsole[level](...args);
		try {
			const message = args.map(formatMainLogArg).join(" ").replace(/https?:\/\/\S+/g, "[url]");
			writeMainLog(level + ": " + message);
			appendEventLog({ component: "main", level: level === "log" ? "info" : level, message });
			const entry = {
			time: new Date().toLocaleTimeString(),
			level,
			source: "main",
			message,
		};
			mainLogs.push(entry);
		if (mainLogs.length > 100) mainLogs.shift();
		if (appState?.mainWindow && !appState.mainWindow.isDestroyed()) {
			appState.mainWindow.webContents.send("main-log-entry", entry);
		}
	} catch (_) {
		}
	};
});

const appState = {
	incidents: { count: 0, red: false, keys: new Map() },
	/** @type {BrowserWindow | null} */
	mainWindow: null,
	/** @type {BrowserWindow | null} */
	secondaryWindow: null,
	/** @type {BrowserWindow | null} */
	floatingDropWindow: null,
	floatingDropReady: false,
	floatingDropWindowReady: false,
	floatingDropCount: 0,
	sessionAdded: 0,
	floatingDropQueue: null,
	floatingDropProgress: null,
	/** @type {Tray | null} */
	tray: null,
	isQuitting: false,
	indexPageIsOpen: true,
	trayEnabled: false,
	loadedLanguage: {},
	config: {},
	lastAutoSend: 0,
	downloadHistory: new DownloadHistory(),
	autoUpdateEnabled: false,
	isManualUpdateCheck: false,
	updateChannel: "stable",
	/** @type {string | null} Currently registered global hotkey accelerator */
	registeredHotkeyAccelerator: null,
};

async function loadConfiguration() {
	try {
		const fileContent = await fs.readFile(CONFIG_FILE_PATH, "utf8");
		appState.config = JSON.parse(fileContent);
		if (typeof appState.config.autoSendLogs !== "boolean") appState.config.autoSendLogs = true;
	} catch (error) {
		console.log(
			"Could not load config file, using defaults.",
			error.message,
		);
		appState.config = {
			bounds: { width: 900, height: 640 },
			isMaximized: false,
			autoSendLogs: true,
		};
	}
}

function saveConfiguration(config = appState.config) {
	try {
		const temporaryPath = `${CONFIG_FILE_PATH}.tmp`;
		writeFileSync(temporaryPath, JSON.stringify(config, null, 2), { mode: 0o600 });
		renameSync(temporaryPath, CONFIG_FILE_PATH);
		return true;
	} catch (error) {
		console.error("Failed to save configuration:", error);
		return false;
	}
}

async function loadTranslations() {
	const locale = isTestEnv ? "en" : app.getSystemLocale();
	const defaultLangPath = path.join(__dirname, "translations", "en.json");
	let fallbackData = {};
	try {
		const defaultContent = await fs.readFile(defaultLangPath, "utf8");
		fallbackData = JSON.parse(defaultContent);
	} catch (e) {
		console.error("Failed to load default translations:", e);
	}

	let langPath = path.join(__dirname, "translations", `${locale}.json`);
	let localeData = {};
	if (locale !== "en") {
		try {
			await fs.access(langPath);
			const fileContent = await fs.readFile(langPath, "utf8");
			localeData = JSON.parse(fileContent);
		} catch {
			const baseCode = locale.split("-")[0];
			const altPath = path.join(__dirname, "translations", `${baseCode}.json`);
			try {
				const altContent = await fs.readFile(altPath, "utf8");
				localeData = JSON.parse(altContent);
			} catch (_) { }
		}
	}

	appState.loadedLanguage = { ...fallbackData, ...localeData };
}

/**
 * @param {string} phrase The key to translate.
 * @returns {string} The translated string or the key itself.
 */
function i18n(phrase) {
	if (!appState.loadedLanguage || typeof appState.loadedLanguage !== "object") return phrase;
	return appState.loadedLanguage[phrase] || phrase;
}

function recordIncident({ component, op = "", code = "" }) {
	const key = `${component}:${op}:${String(code)}`;
	const now = Date.now();
	const recordedAt = appState.incidents.keys.get(key);
	if (recordedAt !== undefined && now - recordedAt < 60000) return;
	appState.incidents.keys.set(key, now);
	appState.incidents.count += 1;
	appState.incidents.red = true;
	appendEventLog({ component, level: "error", code, op, message: "incident" });
	if (appState.config.autoSendLogs !== false && Date.now() - appState.lastAutoSend >= 10 * 60 * 1000) {
		appState.lastAutoSend = Date.now();
		setImmediate(async () => {
			try {
				const result = await sendLogArchive();
				writeMainLog("logs-auto-send: " + (result?.ok ? "ok" : "error") + " " + (result?.code || (result?.ok ? "200" : "unknown")));
			} catch (_) {
				writeMainLog("logs-auto-send: error unknown");
			}
		});
	}
	const win = appState.mainWindow;
	if (win && !win.isDestroyed()) win.webContents.send("incident:state", { count: appState.incidents.count, red: appState.incidents.red });
}

let clipboardWatcherTimer;
let dragOffset;
let dragTimer;
let dragStartedAt;
let lastClipboardText = "";
let readingClipboard = false;
const clipboardHealth = {
	current: "A",
	failStreak: 0,
	scores: {
		A: { ok: 0, empty: 0, junk: 0 },
		B: { ok: 0, empty: 0, junk: 0 },
		C: { ok: 0, empty: 0, junk: 0 },
	},
};
const recentClipboardIds = new Map();
let clipboardPendingSince = 0;
let lastClipboardBusyLogAt = 0;
let lastClipboardEmptyLogAt = 0;
let lastClipboardSameLogAt = 0;
let clipboardSummaryStartedAt = Date.now();
const clipboardSummary = { ticks: 0, changes: 0, added: 0, skipped: 0 };

function appendClipboardLog(text) {
	try {
		appendFileSync(path.join(app.getPath("userData"), "clipboard.log"), `${new Date().toISOString()} ${text}\n`);
	} catch {
		// Clipboard logging must not interrupt the app.
	}
	appendEventLog({ component: "clipboard", message: text });
}

async function readClipboardByStrategy() {
	const printableEnough = (value) => (value.match(/[\x20-\x7E\u00A0-\uFFFF]/g) || []).length >= 3;
	const read = async () => {
		try { return (await clipboard.readText()).trim(); } catch { return ""; }
	};
	let strategy = clipboardHealth.current;
	let text = await read();
	if (strategy === "A" && (!text || text === lastClipboardText)) {
		await new Promise((resolve) => setTimeout(resolve, 120));
		strategy = "B";
		text = await read();
	} else if (strategy === "B" || strategy === "C") {
		// Start with the strategy selected by the health tracker.
	} else if (strategy !== "A") {
		strategy = "A";
	}
	if (strategy === "C") {
		text = text.replace(/[\x00-\x1F\x7F-\x9F]/g, "");
	} else if (!/http/i.test(text) || !printableEnough(text)) {
		strategy = "C";
		text = (await read()).replace(/[\x00-\x1F\x7F-\x9F]/g, "");
	}
	return { text, strategy };
}

function recordClipboardResult(strategy, kind) {
	clipboardHealth.scores[strategy][kind] += 1;
	if (kind === "ok") {
		clipboardHealth.failStreak = 0;
		clipboardHealth.current = strategy;
	} else {
		clipboardHealth.failStreak += 1;
		if (clipboardHealth.failStreak >= 3) {
			const order = ["A", "B", "C"];
			clipboardHealth.current = order[(order.indexOf(clipboardHealth.current) + 1) % order.length];
			clipboardHealth.failStreak = 0;
			appendClipboardLog(`strategy-switch current=${clipboardHealth.current}`);
		}
	}
}

const gotTheLock = isTestEnv ? true : app.requestSingleInstanceLock();

if (!gotTheLock) {
	writeMainLog("single-instance lock busy, exiting");
	app.quit();
} else {
	app.on("second-instance", () => {
		if (appState.mainWindow && !isTestEnv) {
			if (appState.mainWindow.isMinimized())
				appState.mainWindow.restore();
			appState.mainWindow.show();
			appState.mainWindow.focus();
			if (app.dock) app.dock.show();
		}
	});
}

app.whenReady().then(async () => {
	writeMainLog("lifecycle: ready t=" + (Date.now() - BOOT_TIME));
	const electronUpdates = app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE;
	if (electronUpdates) {
		autoUpdater.autoDownload = false;
		autoUpdater.autoInstallOnAppQuit = false;
		writeMainLog("update:electron state=init");
		const logElectronUpdate = (state, details = {}) => {
			const suffix = Object.entries(details).map(([key, value]) => `${key}=${value}`).join(" ");
			writeMainLog(`update:electron state=${state}${suffix ? ` ${suffix}` : ""}`);
			appendEventLog({ component: "update", level: "info", op: "electron", code: state });
		};
		autoUpdater.on("error", (error) => logElectronUpdate("error", { message: error?.message || String(error) }));
		autoUpdater.on("update-available", (info) => logElectronUpdate("update-available", { version: info?.version || "" }));
		autoUpdater.on("download-progress", (progress) => logElectronUpdate("download-progress", { percent: progress?.percent ?? "" }));
		autoUpdater.on("update-downloaded", (info) => logElectronUpdate("update-downloaded", { version: info?.version || "" }));
	}
	if (process.platform === "win32") {
		app.setAppUserModelId("com.arwox.ytdownloader");
		writeMainLog("app: user-model-id set");
	}
	if (adoptDesktopCopy()) return;
	try {
		const executableDirectory = path.dirname(process.execPath);
		for (const name of await fs.readdir(executableDirectory)) {
			if (name.endsWith(".old")) await fs.unlink(path.join(executableDirectory, name)).catch(() => {});
		}
	} catch (_) {}
	await ffmpegInitialization;
	if (process.argv.includes("--log-file")) writeMainLog("log-file flag received");
	console.log("Log file:", LOG_FILE_PATH);
	if (!globalShortcut.isRegistered("CommandOrControl+Q")) {
		globalShortcut.register("CommandOrControl+Q", () => app.quit());
	}
	await initialize();
	ipcMain.handle("queue:load", () => queueStore.loadQueue(app.getPath("userData")));
	ipcMain.handle("queue:save", (_event, items) => queueStore.saveQueue(app.getPath("userData"), items));

	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) {
			createWindow();
		}
	});
});

app.on("before-quit", () => {
	writeMainLog("lifecycle: before-quit t=" + (Date.now() - BOOT_TIME));
	appState.isQuitting = true;
	clearInterval(clipboardWatcherTimer);
	clipboardWatcherTimer = null;
	globalShortcut.unregisterAll();
	saveConfiguration();
});

app.on("child-process-gone", (_event, details) => {
	try {
		writeMainLog("child-gone: type=" + details.type + " reason=" + details.reason + " exit=" + details.exitCode);
		appendEventLog({ component: "crash", level: "error", op: "child-gone", message: details.type + ":" + details.reason });
	} catch (_) {
		// Child process logging must not interrupt the app.
	}
});

app.on("will-quit", () => {
	if (dragTimer) { clearInterval(dragTimer); dragTimer = null; }
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		app.quit();
	}
});

/**
 * Initializes the application by loading config, translations,
 * and setting up handlers.
 */
async function initialize() {
	await Promise.all([loadConfiguration(), loadTranslations()]);
	console.log("Build:", app.getVersion(), "commit:", buildInfo?.commit || "unknown", "built:", buildInfo?.builtAt || "unknown");

	registerIpcHandlers();

	createWindow();
	writeMainLog("lifecycle: createWindow t=" + (Date.now() - BOOT_TIME));
	startClipboardWatcher();
	screen.on("display-removed", repositionFloatingDrop);
	screen.on("display-metrics-changed", repositionFloatingDrop);

}

function createWindow() {
	const bounds = appState.config.bounds || {};

	appState.mainWindow = new BrowserWindow({
		...bounds,
		x: isTestEnv ? -10000 : bounds.x,
		y: isTestEnv ? -10000 : bounds.y,
		minWidth: 680,
		minHeight: 500,
		autoHideMenuBar: true,
		show: isTestEnv ? true : false,
		skipTaskbar: isTestEnv ? true : false,
		opacity: isTestEnv ? 0 : 1,
		...(process.platform === "win32"
			? { icon: path.join(__dirname, "resources/icon.ico") }
			: { icon: path.join(__dirname, "assets/images/icon.png") }),
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			preload: path.join(__dirname, "preload.js"),
			spellcheck: false,
			backgroundThrottling: false,
		},
	});
	Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "File", submenu: [{ label: "Exit", accelerator: "CmdOrCtrl+Q", click: () => app.quit() }] }]));
	if (process.argv.includes("--devtools")) {
		appState.mainWindow.webContents.openDevTools();
	}

	appState.mainWindow.webContents.on("console-message", (_event, level, message) => writeMainLog("renderer[" + level + "]: " + maskSecrets(message)));
	appState.mainWindow.loadFile("html/index.html");

	appState.mainWindow.once("ready-to-show", () => {
		if (!isTestEnv) {
			appState.mainWindow.show();
			if (appState.config.isMaximized) {
				appState.mainWindow.maximize();
			}
		}
	});

	const saveBounds = () => {
		if (!isTestEnv && appState.mainWindow && !appState.mainWindow.isMaximized()) {
			appState.config.bounds = appState.mainWindow.getBounds();
		}
	};

	appState.mainWindow.on("resize", saveBounds);
	appState.mainWindow.on("move", saveBounds);
	appState.mainWindow.on("show", resumeClipboardWatcher);

	appState.mainWindow.on("maximize", () => {
		appState.config.isMaximized = true;
	});

	appState.mainWindow.on("unmaximize", () => {
		appState.config.isMaximized = false;
	});

	appState.mainWindow.on("close", (event) => {
		if (!appState.isQuitting && appState.trayEnabled) {
			event.preventDefault();
			appState.mainWindow.hide();
			if (app.dock) app.dock.hide();
		}
	});

	appState.mainWindow.webContents.on("did-start-loading", suspendFloatingDrop);
	appState.mainWindow.webContents.on("did-fail-load", (_e, code, desc, url, isMainFrame) => {
		if (code === -3 /* ERR_ABORTED */ || code === 0) return;
		if (!isMainFrame) return;
		recordIncident({ component: "window", code });
		console.error("did-fail-load:", code, desc, url);
		try {
			dialog.showErrorBox("ytDownloader", "Window failed to load: " + code + " " + desc);
		} catch (_) {
			// Error reporting must not interrupt the app.
		}
	});
	appState.mainWindow.webContents.on("did-finish-load", () => {
		console.log("main window loaded");
		const binaries = {
			ffmpegPath: resolvedFfmpegDir,
			ffmpegExe: resolvedFfmpegExe,
			ffprobeExe: resolvedFfprobeExe,
			ffmpegVersion: resolvedFfmpegVersion,
		};
		appState.mainWindow.webContents.executeJavaScript("if (window.AppBinaries) Object.assign(window.AppBinaries, " + JSON.stringify(binaries) + ")").catch(() => {});
	});
	appState.mainWindow.webContents.on("render-process-gone", (_e, details) => {
		suspendFloatingDrop();
		recordIncident({ component: "renderer", code: details?.reason || "" });
		console.error("render-process-gone:", details.reason);
	});
	appState.mainWindow.webContents.on("preload-error", (_e, p, err) => console.error("preload-error:", p, err?.message));
	appState.mainWindow.on("closed", () => {
		appState.mainWindow = null;
		appState.floatingDropReady = false;
		appState.floatingDropCount = 0;
		appState.floatingDropQueue = null;
		appState.floatingDropWindow?.destroy();
	});
}

function getFloatingDropSettings() {
	const settings = appState.config.floatingDrop;
	return {
		enabled: settings?.enabled !== false,
		autoStart: settings?.autoStart !== false,
		opacity: Number.isFinite(settings?.opacity) ? Math.min(1, Math.max(0.25, settings.opacity)) : 0.85,
		scale: Number.isFinite(settings?.scale) ? Math.min(1.6, Math.max(0.8, settings.scale)) : 1,
	};
}

function getFloatingDropPosition(position) {
	const { width, height } = FLOATING_DROP_SIZE;
	if (Number.isInteger(position?.x) && Number.isInteger(position?.y)) {
		const { x, y } = position;
		const area = screen.getDisplayMatching({ x, y, width, height }).workArea;
		return {
			x: Math.max(area.x, Math.min(x, area.x + area.width - width)),
			y: Math.max(area.y, Math.min(y, area.y + area.height - height)),
		};
	}
	const area = screen.getPrimaryDisplay().workArea;
	return { x: Math.max(area.x, area.x + area.width - width - 24), y: area.y + 24 };
}

function repositionFloatingDrop() {
	const win = appState.floatingDropWindow;
	if (!win || isTestEnv) return;
	const { x, y } = win.getBounds();
	const position = getFloatingDropPosition({ x, y });
	if (x !== position.x || y !== position.y) win.setPosition(position.x, position.y);
}

function suspendFloatingDrop() {
	appState.floatingDropReady = false;
	appState.floatingDropCount = 0;
	appState.floatingDropQueue = null;
	appState.floatingDropWindow?.hide();
}

function syncFloatingDropWindow() {
	const { floatingDropWindow: win, floatingDropCount: count } = appState;
	if (!win || !appState.floatingDropWindowReady) return;
	const { opacity, scale } = getFloatingDropSettings();
	win.webContents.send("floating-drop:state", {
		count,
		total: appState.sessionAdded,
		opacity,
		scale,
		progress: appState.floatingDropProgress,
		queue: appState.floatingDropQueue,
		labels: {
			title: i18n("floatingDropTitle"),
			open: i18n("floatingDropOpen"),
			added: i18n("floatingDropAdded"),
			duplicate: i18n("floatingDropDuplicate"),
			invalid: i18n("invalidUrl"),
		},
	});
}

function showFloatingDropWindow(win) {
	if (isTestEnv || win.isVisible() || !appState.floatingDropWindowReady) return;
	win.showInactive();
	// Some Linux compositors do not support showing an inactive window.
	if (!win.isVisible()) win.show();
}

function updateFloatingDropWindow() {
	const win = appState.floatingDropWindow;
	if (!getFloatingDropSettings().enabled) {
		win?.destroy();
		return;
	}
	if (!appState.floatingDropReady || appState.isQuitting) return;
	if (win) {
		syncFloatingDropWindow();
		showFloatingDropWindow(win);
		return;
	}

	const position = isTestEnv ? { x: -10000, y: -10000 } : getFloatingDropPosition(appState.config.floatingDropPosition);
	const overlay = new BrowserWindow({
		...FLOATING_DROP_SIZE,
		...position,
		show: false,
		frame: false,
		transparent: true,
		hasShadow: false,
		roundedCorners: false,
		resizable: false,
		alwaysOnTop: true,
		skipTaskbar: true,
		webPreferences: {
			preload: path.join(__dirname, "src/floating-drop-preload.js"),
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	appState.floatingDropWindow = overlay;
	overlay.webContents.on("will-navigate", (event) => event.preventDefault());
	overlay.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
	overlay.on("move", () => {
		if (isTestEnv) return;
		const { x, y } = overlay.getBounds();
		appState.config.floatingDropPosition = { x, y };
	});
	overlay.on("closed", () => {
		appState.floatingDropWindow = null;
		appState.floatingDropWindowReady = false;
		if (dragTimer) { clearInterval(dragTimer); dragTimer = null; }
	});
	overlay.loadFile("html/floating-drop.html").catch((error) => {
		if (overlay.isDestroyed()) return;
		console.error("Could not load floating drop window:", error.message);
		overlay.destroy();
	});
}

function startClipboardWatcher() {
	resumeClipboardWatcher();
}

function pauseClipboardWatcher() {
	if (clipboardWatcherTimer) {
		clearInterval(clipboardWatcherTimer);
		clipboardWatcherTimer = null;
	}
	appendClipboardLog("watcher-paused");
}

async function resumeClipboardWatcher() {
	if (clipboardWatcherTimer) {
		appendClipboardLog("watcher-skip: running");
		return;
	}
	if (!appState.mainWindow || appState.mainWindow.isDestroyed()) {
		appendClipboardLog("watcher-skip: no-main-window");
		return;
	}
	if (appState.config.floatingDrop?.enabled === false) {
		appendClipboardLog("watcher-skip: disabled");
		return;
	}
	try { lastClipboardText = (await clipboard.readText()).trim(); } catch { lastClipboardText = ""; }

	clipboardWatcherTimer = setInterval(async () => {
		clipboardSummary.ticks += 1;
		if (Date.now() - clipboardSummaryStartedAt >= 60000) {
			appendClipboardLog(`watch-summary ticks=${clipboardSummary.ticks} changes=${clipboardSummary.changes} added=${clipboardSummary.added} skipped=${clipboardSummary.skipped}`);
			clipboardSummary.ticks = clipboardSummary.changes = clipboardSummary.added = clipboardSummary.skipped = 0;
			clipboardSummaryStartedAt = Date.now();
		}
		if (readingClipboard) {
			if (Date.now() - lastClipboardBusyLogAt >= 30000) {
				lastClipboardBusyLogAt = Date.now();
				appendClipboardLog("watcher-busy");
			}
			return;
		}
		readingClipboard = true;

		try {
			const readStarted = Date.now();
			const { text, strategy } = await readClipboardByStrategy();
			const readMs = Date.now() - readStarted;
			if (!text && text !== lastClipboardText) {
				lastClipboardText = text;
				clipboardSummary.changes += 1;
				appendClipboardLog(`clip:0 sha=${crypto.createHash("sha1").update(text).digest("hex").slice(0, 8)} host=-`);
				clipboardSummary.skipped += 1;
				appendClipboardLog("clip-decision added=0 duplicates=0 rejected=1 reason=empty");
			}
			if (!text) {
				recordClipboardResult(strategy, "empty");
				if (Date.now() - lastClipboardEmptyLogAt >= 60000) {
					lastClipboardEmptyLogAt = Date.now();
					appendClipboardLog("watch-tick empty");
				}
				return;
			}
			if (text === lastClipboardText) {
				if (Date.now() - lastClipboardSameLogAt >= 60000) {
					lastClipboardSameLogAt = Date.now();
					appendClipboardLog("watch-tick same len=" + text.length);
				}
				return;
			}

			lastClipboardText = text;
			clipboardSummary.changes += 1;
			const firstUrl = (text.match(/https?:\/\/[^\s"'<>`]+/i) || [])[0];
			let loggedHost = "-";
			try { if (firstUrl) loggedHost = new URL(firstUrl).hostname.toLowerCase() || "-"; } catch {}
			appendClipboardLog(`clip:${text.length} sha=${crypto.createHash("sha1").update(text).digest("hex").slice(0, 8)} host=${loggedHost}`);
			let found = 0;
			let duplicates = 0;
			let rejected = 0;
			let decisionReason = "none";
			let validIds = 0;
			const matches = text.match(/https?:\/\/[^\s"'<>`]+/gi) || [];
			appendClipboardLog(`text_changed tokens=${text.split(/\s+/).filter(Boolean).length} matches=${matches.length}`);
		if ((strategy === "C" && text.length < 8) || !/http/i.test(text) || (text.match(/[\x20-\x7E\u00A0-\uFFFF]/g) || []).length < 3) {
				recordClipboardResult(strategy, "junk");
				const score = clipboardHealth.scores[strategy];
				appendClipboardLog(`strategy=${strategy} score=ok:${score.ok} empty:${score.empty} junk:${score.junk}`);
				appendClipboardLog("reject noturl");
				rejected += 1;
				decisionReason = "noturl";
				appendClipboardLog("candidates=0");
				clipboardSummary.skipped += 1;
				appendClipboardLog(`clip-decision added=0 duplicates=0 rejected=${rejected} reason=${decisionReason}`);
				return;
			}
			for (const match of matches.slice(0, 20)) {
				try {
					const candidate = match.replace(/#.*$/, "").replace(/[.,;:!?)\]}]+$/, "");
					const url = new URL(candidate);
					const host = url.hostname.toLowerCase();
					let videoId = null;

					if (host === "youtu.be") {
						videoId = url.pathname.split("/").filter(Boolean)[0];
					} else if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
						if (url.pathname === "/watch") {
							videoId = url.searchParams.get("v");
						} else {
							videoId = url.pathname.match(/^\/shorts\/([^/]+)/)?.[1];
						}
					}

					if (!videoId) { appendClipboardLog("reject host=" + host); rejected += 1; decisionReason = "host"; }

					if (videoId) {
						validIds++;
						const now = Date.now();
						for (const [id, seenAt] of recentClipboardIds) {
							if (now - seenAt > 60000) recentClipboardIds.delete(id);
						}
						const previous = recentClipboardIds.get(videoId);
						if (previous !== undefined && now - previous <= 5000) {
							appendClipboardLog(`dedupe videoId=${videoId}`);
							duplicates += 1;
							continue;
						}
						recentClipboardIds.set(videoId, now);
						appState.mainWindow?.webContents.send("floating-drop:add", `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, true);
						appState.sessionAdded += 1;
						syncFloatingDropWindow();
						found++;
						clipboardPendingSince = Date.now();
						appendClipboardLog(`readMs=${readMs} host=${host}`);
					}
				} catch {
					appendClipboardLog("reject noturl");
					rejected += 1;
					decisionReason = "noturl";
				}
			}
			if (validIds) recordClipboardResult(strategy, "ok");
			else recordClipboardResult(strategy, "junk");
			const score = clipboardHealth.scores[strategy];
			appendClipboardLog(`strategy=${strategy} score=ok:${score.ok} empty:${score.empty} junk:${score.junk}`);
			appendClipboardLog(`candidates=${found}`);
			if (found === 0 && duplicates === 0 && rejected === 0) { rejected = 1; decisionReason = matches.length ? "host" : "noturl"; }
			if (rejected && decisionReason === "none") decisionReason = "host";
			clipboardSummary.added += found;
			clipboardSummary.skipped += duplicates + rejected;
			appendClipboardLog(`clip-decision added=${found} duplicates=${duplicates} rejected=${rejected} reason=${decisionReason}`);
		} catch {
			return;
		} finally {
			readingClipboard = false;
		}
	}, 500);
	appendClipboardLog("watcher-start interval=500 enabled=" + (appState.config.floatingDrop?.enabled !== false));
}

function registerFloatingDropIpc() {
	const fromWindow = (event, win) =>
		win && !win.isDestroyed() &&
		event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame;
	const fromMain = (event) => fromWindow(event, appState.mainWindow);
	const fromOverlay = (event) => fromWindow(event, appState.floatingDropWindow);

	ipcMain.handle("floating-drop:get-settings", (event) => {
		if (!fromMain(event)) throw new Error("Invalid floating drop settings sender");
		return getFloatingDropSettings();
	});
	ipcMain.handle("log-mode:get", (event) => {
		if (!fromMain(event)) throw new Error("Invalid log mode sender");
		return appState.config.logMode === "debug" ? "debug" : "simple";
	});
	ipcMain.handle("log-mode:set", (event, mode) => {
		if (!fromMain(event)) throw new Error("Invalid log mode sender");
		if (mode !== "simple" && mode !== "debug") throw new Error("Invalid log mode");
		const config = { ...appState.config, logMode: mode };
		if (!saveConfiguration(config)) throw new Error("Could not save log mode");
		appState.config = config;
		return mode;
	});
	ipcMain.handle("get-event-log", (event) => {
		if (!fromMain(event)) throw new Error("Invalid event log sender");
		return mainEvents;
	});
	ipcMain.handle("floating-drop:set-settings", (event, settings) => {
		if (!fromMain(event)) throw new Error("Invalid floating drop settings sender");
		const scale = settings?.scale === undefined ? getFloatingDropSettings().scale : settings.scale;
		if (typeof settings?.enabled !== "boolean" || typeof settings.autoStart !== "boolean" ||
			!Number.isFinite(settings.opacity) || settings.opacity < 0.25 || settings.opacity > 1 ||
			typeof scale !== "number" || !Number.isFinite(scale) || scale < 0.8 || scale > 1.6) {
			throw new Error("Invalid floating drop settings");
		}
		const config = {
			...appState.config,
			floatingDrop: {
				clipboard: appState.config.floatingDrop?.clipboard,
				enabled: settings.enabled,
				autoStart: settings.autoStart,
				opacity: settings.opacity,
				scale,
			},
		};
		if (!saveConfiguration(config)) throw new Error("Could not save floating drop settings");
		appState.config = config;
		if (settings.enabled === false) pauseClipboardWatcher();
		else resumeClipboardWatcher();
		updateFloatingDropWindow();
		return getFloatingDropSettings();
	});
	const resetFloatingDropScale = () => {
		const config = {
			...appState.config,
			floatingDrop: { ...appState.config.floatingDrop, scale: 1 },
		};
		if (!saveConfiguration(config)) return false;
		appState.config = config;
		updateFloatingDropWindow();
		return true;
	};
	ipcMain.on("floating-drop:reset-scale", (event) => {
		if (!fromMain(event)) return;
		resetFloatingDropScale();
	});
	ipcMain.on("floating-drop:ready", (event) => {
		if (!fromMain(event)) return;
		appState.floatingDropReady = true;
		updateFloatingDropWindow();
	});
	ipcMain.on("floating-drop:window-ready", (event) => {
		if (!fromOverlay(event)) return;
		appState.floatingDropWindowReady = true;
		updateFloatingDropWindow();
	});
	let recentGripStarts = [];
	ipcMain.on("floating-drop:drag-start", (event) => {
		if (!fromOverlay(event)) return;
		const now = Date.now();
		recentGripStarts = recentGripStarts.filter((startedAt) => now - startedAt < 500);
		recentGripStarts.push(now);
		if (recentGripStarts.length >= 3) {
			recentGripStarts = [];
			resetFloatingDropScale();
			return;
		}
		const win = appState.floatingDropWindow;
		const [wx, wy] = win.getPosition();
		const cursor = screen.getCursorScreenPoint();
		dragOffset = { x: wx - cursor.x, y: wy - cursor.y };
		if (dragTimer) clearInterval(dragTimer);
		dragStartedAt = Date.now();
		dragTimer = setInterval(() => {
			if (!win || win.isDestroyed() || Date.now() - dragStartedAt > 10000) { clearInterval(dragTimer); dragTimer = null; return; }
			const p = screen.getCursorScreenPoint();
			try { win.setPosition(p.x + dragOffset.x, p.y + dragOffset.y); } catch (_) { clearInterval(dragTimer); dragTimer = null; }
		}, 16);
	});
	ipcMain.on("floating-drop:drag-end", (event) => {
		if (!fromOverlay(event)) return;
		if (dragTimer) {
			clearInterval(dragTimer);
			dragTimer = null;
		}
	});
	ipcMain.on("floating-drop:menu", (event) => {
		if (!fromOverlay(event)) return;
		Menu.buildFromTemplate([{ label: "Exit", click: () => app.quit() }]).popup({ window: appState.floatingDropWindow });
	});
	ipcMain.on("floating-drop:count", (event, count) => {
		if (!fromMain(event) || !Number.isSafeInteger(count) || count < 0) return;
		appState.floatingDropCount = count;
		syncFloatingDropWindow();
	});
	ipcMain.on("floating-drop:queue", (event, queue) => {
		if (!fromMain(event)) return;
		const toCount = (value) =>
			Number.isSafeInteger(value) && value >= 0 ? value : 0;
		appState.floatingDropQueue =
			queue && typeof queue === "object"
				? {
						waiting: toCount(queue.waiting),
						total: toCount(queue.total ?? queue.waiting),
						active: toCount(queue.active),
						done: toCount(queue.done),
					}
				: null;
		appState.floatingDropWindow?.webContents.send(
			"floating-drop:queue",
			appState.floatingDropQueue,
		);
	});
	ipcMain.on("floating-drop:progress", (event, payload) => {
		if (!fromMain(event)) return;
		if (payload?.idle === true) {
			appState.floatingDropProgress = null;
			appState.floatingDropWindow?.webContents.send("floating-drop:progress", null);
			return;
		}
		const percent = Number(payload?.percent);
		const speed = typeof payload?.speed === "string" ? payload.speed.slice(0, 16) : "";
		const done = payload?.done === true;
		appState.floatingDropProgress = Number.isFinite(percent) && percent >= 0 && percent <= 100
			? { percent, speed, done }
			: null;
		appState.floatingDropWindow?.webContents.send("floating-drop:progress", appState.floatingDropProgress);
	});
	ipcMain.on("floating-drop:result", (event, result) => {
		if (!fromMain(event) || !FLOATING_DROP_RESULTS.has(result)) return;
		try { appendClipboardLog(`result=${String(result)}`); } catch {}
		if (result === "added" && clipboardPendingSince > 0) {
			appendClipboardLog("added after " + (Date.now() - clipboardPendingSince) + "ms");
			clipboardPendingSince = 0;
		}
		appState.floatingDropWindow?.webContents.send("floating-drop:result", result);
	});
	ipcMain.on("floating-drop:add", (event, raw) => {
		if (!fromOverlay(event) || !appState.floatingDropReady) return;
		if (typeof raw !== "string" || raw.length > 8192) {
			event.reply("floating-drop:result", "invalid");
			return;
		}
		appState.mainWindow.webContents.send("floating-drop:add", raw, getFloatingDropSettings().autoStart);
		appState.sessionAdded += 1;
		syncFloatingDropWindow();
	});
	ipcMain.on("floating-drop:open", (event) => {
		if (!fromOverlay(event) || !appState.floatingDropReady) return;
		const win = appState.mainWindow;
		if (win.isMinimized()) win.restore();
		win.show();
		win.focus();
		if (app.dock) app.dock.show();
		win.webContents.send("floating-drop:open");
	});
}

/**
 * @param {string} file The HTML file to load.
 */
function createSecondaryWindow(file) {
	if (appState.secondaryWindow) {
		appState.secondaryWindow.focus();
		return;
	}

	appState.secondaryWindow = new BrowserWindow({
		parent: appState.mainWindow,
		modal: true,
		show: false,
		x: isTestEnv ? -10000 : undefined,
		y: isTestEnv ? -10000 : undefined,
		skipTaskbar: isTestEnv ? true : false,
		opacity: isTestEnv ? 0 : 1,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			preload: path.join(__dirname, "preload.js"),
		},
		width: 900,
		height: 640,
		minWidth: 680,
		minHeight: 500,
	});

	// appState.secondaryWindow.webContents.openDevTools();
	appState.secondaryWindow.loadFile(file);
	appState.secondaryWindow.setMenu(null);
	appState.secondaryWindow.once("ready-to-show", () => {
		if (!isTestEnv) {
			appState.secondaryWindow.show();
		}
	});

	appState.secondaryWindow.on("closed", () => {
		appState.secondaryWindow = null;
	});
}

/**
 * Creates the system tray icon
 */
function createTray() {
	try {
		if (appState.tray) return;

		let iconPath;
		if (process.platform === "win32") {
			iconPath = { icon: path.join(__dirname, "resources/icon.ico") }.icon;
		} else if (process.platform === "darwin") {
			iconPath = path.join(__dirname, "resources/icons/16x16.png");
		} else {
			iconPath = path.join(__dirname, "resources/icons/256x256.png");
		}

		let image = nativeImage.createFromPath(iconPath);
		writeMainLog(`tray: icon empty=${image.isEmpty()} path=${iconPath}`);
		if (image.isEmpty() && process.platform === "win32") {
			image = nativeImage.createFromPath(path.join(__dirname, "resources/icon.png"));
			writeMainLog(`tray: icon fallback empty=${image.isEmpty()}`);
		}
		appState.tray = new Tray(image.isEmpty() ? iconPath : image);

		const contextMenu = Menu.buildFromTemplate([
		{
			label: i18n("openApp"),
			click: () => {
				appState.mainWindow?.show();
				if (app.dock) app.dock.show();
			},
		},
		{
			label: i18n("pasteVideoLink"),
			click: async () => {
				const text = await clipboard.readText();

				appState.mainWindow?.show();
				if (app.dock) app.dock.show();

				const wc = appState.mainWindow.webContents;

				if (!appState.indexPageIsOpen) {
					wc.once("did-finish-load", () => {
						appState.indexPageIsOpen = true;
						wc.send("navigate-view", "view-home");
						wc.send("link", text);
					});

					await appState.mainWindow.loadFile("html/index.html");
				} else {
					wc.send("navigate-view", "view-home");
					wc.send("link", text);
				}
			},
		},
		{
			label: i18n("downloadPlaylistButton"),
			click: () => {
				if (appState.mainWindow) {
					appState.mainWindow.show();
					appState.mainWindow.webContents.send("navigate-view", "view-playlist");
				}
				if (app.dock) app.dock.show();
			},
		},
		{
			label: i18n("quit"),
			click: () => {
				app.quit();
			},
		},
		]);

		appState.tray.setToolTip("ytDownloader");
		appState.tray.setContextMenu(contextMenu);
		appState.tray.on("click", () => {
			if (appState.mainWindow && !appState.mainWindow.isDestroyed()) {
				if (appState.mainWindow.isMinimized()) appState.mainWindow.restore();
				appState.mainWindow.show();
				appState.mainWindow.focus();
			}

			if (app.dock) app.dock.show();
		});
		writeMainLog("lifecycle: tray t=" + (Date.now() - BOOT_TIME));
	} catch (error) {
		writeMainLog("tray-create error: " + error.message);
		writeMainLog("lifecycle: tray t=" + (Date.now() - BOOT_TIME));
		appState.tray = null;
	}
}

function registerIpcHandlers() {
	registerFloatingDropIpc();
	const fromMain = (event) => appState.mainWindow && !appState.mainWindow.isDestroyed() &&
		event.sender === appState.mainWindow.webContents && event.senderFrame === appState.mainWindow.webContents.mainFrame;
	const updateReleaseUrl = "https://api.github.com/repos/arwox-labs/ytDownloader/releases/latest";
	let latestForkUpdate = null;
	let downloadedForkUpdate = null;
	const versionParts = (version) => String(version).split(/[.+-]/).map((part) => /^\d+$/.test(part) ? Number(part) : 0);
	const isNewerVersion = (candidate, current) => {
		const left = versionParts(candidate);
		const right = versionParts(current);
		for (let index = 0; index < Math.max(left.length, right.length); index++) {
			if ((left[index] || 0) !== (right[index] || 0)) return (left[index] || 0) > (right[index] || 0);
		}
		return false;
	};
	const checkForkUpdate = async () => {
		try {
			const response = await fetch(updateReleaseUrl, {
				headers: { Accept: "application/vnd.github+json", "User-Agent": "ytDownloader" },
				signal: AbortSignal.timeout(15000),
			});
			if (!response.ok) throw new Error(`release lookup failed (${response.status})`);
			const release = await response.json();
			const version = String(release.tag_name || "").replace(/^v/, "");
			const assets = release.assets || [];
			const setupAsset = assets.find((item) => item.name === `YTDownloader_Setup_${version}.exe`) || assets.find((item) => /^YTDownloader_Setup.*\.exe$/i.test(item.name));
			const asset = setupAsset || assets.find((item) => item.name === "YTDownloader_Portable.exe");
			if (!version || !asset?.browser_download_url) throw new Error("update asset missing");
			latestForkUpdate = { version, url: asset.browser_download_url, size: Number(asset.size) || 0, kind: setupAsset ? "setup" : "portable" };
			const result = { ok: true, status: response.status, available: isNewerVersion(version, app.getVersion()), ...latestForkUpdate };
			appendEventLog({ component: "update", level: "debug", op: "check", code: result.available ? "available" : "current" });
			return result;
		} catch (error) {
			appendEventLog({ component: "update", level: "debug", op: "check", code: "error" });
			return { ok: false, error: error?.message || "update check failed" };
		}
	};
	ipcMain.handle("update:check", async () => {
		writeMainLog("info: action: update:check start");
		if (electronUpdates && process.platform === "win32") {
			try {
				const result = await autoUpdater.checkForUpdates();
				const info = result?.updateInfo;
				return { ok: true, status: 200, available: Boolean(info?.version && isNewerVersion(info.version, app.getVersion())), version: info?.version, kind: "electron" };
			} catch (error) {
				writeMainLog("update:electron state=check-error");
			}
		}
		const result = await checkForkUpdate();
		writeMainLog(`info: action: update:check ${result.ok ? "ok" : "error"} ${result.ok ? `status=${result.status} ${result.available ? "available" : "current"}` : result.error}`);
		return result;
	});
	ipcMain.handle("update:download", async (event) => {
		writeMainLog("info: action: update:download start");
		let destination;
		try {
			if (!latestForkUpdate) {
				const checked = await checkForkUpdate();
				if (!checked.ok) throw new Error(checked.error);
			}
			const response = await fetch(latestForkUpdate.url, { headers: { "User-Agent": "ytDownloader" }, signal: AbortSignal.timeout(600000) });
			if (!response.ok) throw new Error(`download failed (${response.status})`);
			if (!response.body) throw new Error("download response has no body");
			destination = path.join(app.getPath("temp"), "ytdownloader-update.exe");
			const total = Number(response.headers.get("content-length")) || latestForkUpdate.size;
			let received = 0;
			const output = createWriteStream(destination);
			const outputFinished = finished(output);
			const progressTimer = setInterval(() => {
				const percent = total > 0 ? Math.min(99, Math.max(0, Math.floor(received / total * 100))) : 0;
				try { event.sender.send("update:progress", { percent, received, total }); } catch (_) {}
			}, 200);
			try {
				for await (const chunk of response.body) {
					received += chunk.length;
					if (!output.write(chunk)) await once(output, "drain");
				}
				output.end();
				await outputFinished;
			} catch (error) {
				output.destroy();
				throw error;
			} finally {
				clearInterval(progressTimer);
			}
			if (received !== latestForkUpdate.size) {
				await fs.unlink(destination).catch(() => {});
				destination = null;
				throw new Error("download size mismatch");
			}
			event.sender.send("update:progress", { percent: 100, received, total });
			downloadedForkUpdate = destination;
			appendEventLog({ component: "update", level: "info", op: "download", code: "ok" });
			writeMainLog(`info: action: update:download ok status=${response.status}`);
			return { ok: true, path: destination };
		} catch (error) {
			if (destination) await fs.unlink(destination).catch(() => {});
			appendEventLog({ component: "update", level: "debug", op: "download", code: "error" });
			writeMainLog(`info: action: update:download error ${error?.message || "update download failed"}`);
			return { ok: false, error: error?.message || "update download failed" };
		}
	});
	const applyForkUpdate = async (event) => {
		writeMainLog("info: action: update:apply start");
		if (electronUpdates && process.platform === "win32") {
			try {
				await autoUpdater.downloadUpdate();
				writeMainLog("update:electron state=downloaded");
				event?.sender.send("update:state", { state: "installing" });
				setTimeout(() => autoUpdater.quitAndInstall(false, true), 500);
				return { ok: true };
			} catch (error) {
				writeMainLog("update:electron state=install-error");
			}
		}
		if (!downloadedForkUpdate) {
			appendEventLog({ component: "update", level: "debug", op: "apply", code: "missing-download" });
			writeMainLog("info: action: update:apply error no downloaded update");
			return { ok: false, error: "no downloaded update" };
		}
		if (latestForkUpdate.kind === "setup" || /^YTDownloader_Setup.*\.exe/i.test(path.basename(downloadedForkUpdate))) {
			if (process.platform === "win32") {
				spawn(downloadedForkUpdate, ["--updated", "/S", "--force-run"], { detached: true, windowsHide: true, stdio: "ignore" });
				writeMainLog(`info: action: update:apply setup=started args=--updated,/S,--force-run path=${downloadedForkUpdate}`);
				event?.sender.send("update:state", { state: "installing" });
				setTimeout(() => app.quit(), 1000);
				return { ok: true };
			}
			writeMainLog("info: action: update:apply setup=unsupported");
		}
		if (process.platform !== "win32") {
			appendEventLog({ component: "update", level: "debug", op: "apply", code: "unsupported" });
			writeMainLog("info: action: update:apply error unsupported platform");
			return { ok: false, error: "unsupported platform" };
		}
		let desktopFiles = [];
		try { desktopFiles = require("fs").readdirSync(app.getPath("desktop")); } catch (_) {}
		let storedPath = null;
		try { storedPath = readFileSync(installPathFile, "utf8").trim() || null; } catch (_) {}
		const plan = chooseAdoptTarget({ currentExe: realExecutable(), desktopPath: app.getPath("desktop"), desktopFiles, storedPath });
		const target = plan.action === "copy" ? plan.target : realExecutable();
		writeMainLog(`info: action: update:apply target=${target} source=${downloadedForkUpdate}`);
		const old = `${target}.old`;
		try {
			const probe = path.join(path.dirname(target), ".write-probe");
			try {
				writeFileSync(probe, "", "utf8");
				unlinkSync(probe);
			} catch (_) {
				try { unlinkSync(probe); } catch (_) {}
				return { ok: false, error: "read-only" };
			}
			const script = path.join(app.getPath("temp"), `ytdownloader-update-${Date.now()}.ps1`);
			const psQuote = (value) => `'${String(value).replace(/'/g, "''")}'`;
			const log = path.join(app.getPath("temp"), "ytdownloader-update.log");
			const lines = [
				`$target = ${psQuote(target)}`,
				`$source = ${psQuote(downloadedForkUpdate)}`,
				`$old = ${psQuote(old)}`,
				`$log = ${psQuote(log)}`,
				`$processIdToWait = ${process.pid}`,
				`Add-Content -LiteralPath $log -Value "helper started pid=$processIdToWait" -Encoding UTF8`,
				"for ($i = 0; $i -lt 60; $i++) {",
				"  if (-not (Get-Process -Id $processIdToWait -ErrorAction SilentlyContinue)) { break }",
				"  Start-Sleep -Milliseconds 500",
				"}",
				`Add-Content -LiteralPath $log -Value "wait complete" -Encoding UTF8`,
				"try { Move-Item -LiteralPath $target -Destination $old -Force -ErrorAction Stop; Add-Content -LiteralPath $log -Value 'backup moved' -Encoding UTF8 } catch { Add-Content -LiteralPath $log -Value ('backup failed: ' + $_.Exception.Message) -Encoding UTF8; exit 1 }",
				"$replaced = $false",
				"for ($i = 1; $i -le 60; $i++) {",
				"  try { Move-Item -LiteralPath $source -Destination $target -Force -ErrorAction Stop; $replaced = $true; break } catch { Add-Content -LiteralPath $log -Value ('replace attempt ' + $i + ' failed: ' + $_.Exception.Message) -Encoding UTF8; Start-Sleep -Seconds 1 }",
				"}",
				"if ($replaced) {",
				`  Add-Content -LiteralPath $log -Value 'replaced=1' -Encoding UTF8`,
				"  Start-Process -FilePath $target",
				"  exit 0",
				"}",
				`Add-Content -LiteralPath $log -Value 'replaced=0' -Encoding UTF8`,
				"try { Move-Item -LiteralPath $old -Destination $target -Force -ErrorAction Stop; Add-Content -LiteralPath $log -Value 'backup restored' -Encoding UTF8 } catch { Add-Content -LiteralPath $log -Value ('restore failed: ' + $_.Exception.Message) -Encoding UTF8 }",
				"exit 1",
			];
			writeFileSync(script, lines.join("\r\n"), "utf8");
			event?.sender.send("update:state", { state: "installing" });
			const helper = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", ..."-WindowStyle Hidden".split(" "), "-File", script], { detached: true, windowsHide: true, stdio: "ignore" });
			helper.unref();
			event?.sender.send("update:state", { state: "restarting" });
			appendEventLog({ component: "update", level: "info", op: "apply", code: "ok" });
			writeMainLog("info: action: update:apply ok helper=started");
			setTimeout(() => app.quit(), 800);
			return { ok: true };
		} catch (error) {
			appendEventLog({ component: "update", level: "debug", op: "apply", code: "error" });
			writeMainLog(`info: action: update:apply error ${error?.message || "update apply failed"}`);
			return { ok: false, error: error?.message || "update apply failed" };
		}
	};
	ipcMain.handle("update:apply", (event) => applyForkUpdate(event));
	ipcMain.handle("logs:send", async (event) => {
		if (!fromMain(event)) {
			writeMainLog("info: action: logs:send error invalid sender");
			return { ok: false, error: "invalid sender" };
		}
		const result = await sendLogArchive();
		writeMainLog(result.ok ? `info: action: logs:send ok id=${result.id || ""}` : `info: action: logs:send error ${result.error}`);
		return result;
	});
	ipcMain.handle("incident:get", () => ({ count: appState.incidents.count, red: appState.incidents.red }));
	ipcMain.handle("incident:clear", (event) => {
		if (!fromMain(event)) return { ok: false };
		appState.incidents.red = false;
		return { ok: true };
	});
	ipcMain.on("ytdlp:error", (event, payload) => {
		if (!fromMain(event)) return;
		const classification = classifyIncident({ code: payload?.code, isCancelled: appState.isCancelled === true, isQuitting: appState.isQuitting === true });
		if (classification.incident === true) recordIncident({ component: "ytdlp", code: payload?.code, op: payload?.op });
	});
	ipcMain.handle("get-main-logs", () => mainLogs);
	ipcMain.on("append-event-log", (_event, payload) => {
		if (!payload || typeof payload !== "object") return;
		appendEventLog({ component: "ytdlp", level: "error", code: payload.code, message: payload.message });
	});
	ipcMain.on("autoUpdate", (_event, status) => {
		appState.autoUpdateEnabled = status;

		if (status) {
			checkForkUpdate();
		}
	});

	ipcMain.on("set-update-channel", () => {});

	ipcMain.on("check-for-updates", async (_event, opts = {}) => {
		const result = await checkForkUpdate();
		const target = appState.mainWindow?.webContents;
		if (!target || appState.mainWindow.isDestroyed()) return;
		if (!result.ok) target.send("update-error", { message: result.error, isManual: Boolean(opts.isManual) });
		else if (result.available) target.send("update-available", { version: result.version, releaseNotes: "", isManual: Boolean(opts.isManual), platform: process.platform, arch: process.arch, isZipBuild: false, isAppImage: false });
		else target.send("update-not-available", { version: app.getVersion(), isManual: Boolean(opts.isManual) });
	});

	ipcMain.on("download-update", async () => {
		try {
			const checked = latestForkUpdate || await checkForkUpdate();
			if (!checked.ok) throw new Error(checked.error);
			const response = await fetch(checked.url, { headers: { "User-Agent": "ytDownloader" }, signal: AbortSignal.timeout(120000) });
			if (!response.ok) throw new Error(`download failed (${response.status})`);
			const bytes = Buffer.from(await response.arrayBuffer());
			if (bytes.length !== checked.size) throw new Error("download size mismatch");
			downloadedForkUpdate = path.join(app.getPath("temp"), "ytdownloader-update.exe");
			await fs.writeFile(downloadedForkUpdate, bytes);
			appendEventLog({ component: "update", level: "debug", op: "download", code: "ok" });
			if (appState.mainWindow && !appState.mainWindow.isDestroyed()) appState.mainWindow.webContents.send("update-downloaded", { version: checked.version });
		} catch (err) {
			appendEventLog({ component: "update", level: "debug", op: "download", code: "error" });
			console.error("Download update failed:", err);
			if (appState.mainWindow && !appState.mainWindow.isDestroyed()) {
				appState.mainWindow.webContents.send("update-error", {
					message: err?.message || "Failed to download update",
					isManual: true,
				});
			}
		}
	});

	ipcMain.on("install-update", (event, opts = {}) => {
		const isSilent = opts.isSilent !== undefined ? opts.isSilent : true;
		const isForceRunAfter = opts.isForceRunAfter !== undefined ? opts.isForceRunAfter : true;
		const result = applyForkUpdate(event);
		if (!result.ok && appState.mainWindow && !appState.mainWindow.isDestroyed()) appState.mainWindow.webContents.send("update-error", { message: result.error, isManual: true });
	});

	ipcMain.on("reload", () => {
		appState.mainWindow?.reload();
		appState.secondaryWindow?.reload();
	});

	ipcMain.on("get-version", (event) => {
		event.sender.send("version", app.getVersion());
	});

	ipcMain.on("show-file", async (_event, fullPath) => {
		try {
			await fs.stat(fullPath);
			shell.showItemInFolder(fullPath);
		} catch (error) { }
	});

	ipcMain.handle("show-file", async (_event, fullPath) => {
		try {
			await fs.stat(fullPath);
			shell.showItemInFolder(fullPath);

			return { success: true };
		} catch (error) {
			return { success: false, error: error.message };
		}
	});

	ipcMain.handle("open-folder", async (_event, folderPath) => {
		try {
			await fs.stat(folderPath);
			const result = await shell.openPath(folderPath);
			if (result) {
				return { success: false, error: result };
			} else {
				return { success: true };
			}
		} catch (error) {
			return { success: false, error: error.message };
		}
	});

	function resolveHtmlPath(file) {
		if (existsSync(file)) {
			return file;
		}
		const basename = path.basename(file);
		const htmlPath = path.join(__dirname, "html", basename);
		if (existsSync(htmlPath)) {
			return htmlPath;
		}
		const rootPath = path.join(__dirname, file);
		if (existsSync(rootPath)) {
			return rootPath;
		}
		return file;
	}

	ipcMain.on("load-win", (_event, file) => {
		appState.indexPageIsOpen = file.includes("index.html");
		const targetPath = resolveHtmlPath(file);
		appState.mainWindow?.loadFile(targetPath);
	});

	ipcMain.on("load-page", (_event, file) => {
		const targetPath = resolveHtmlPath(file);
		createSecondaryWindow(targetPath);
	});

	ipcMain.on("close-secondary", () => {
		appState.secondaryWindow?.close();
	});

	ipcMain.on("quit", () => {
		app.quit();
	});

	ipcMain.on("select-location-main", async (_event, currentDir) => {
		if (!appState.mainWindow) return;
		const defaultPath = (typeof currentDir === "string" && currentDir) || app.getPath("downloads");
		const { canceled, filePaths } = await dialog.showOpenDialog(
			appState.mainWindow,
			{ defaultPath, properties: ["openDirectory"] },
		);
		if (!canceled && filePaths.length > 0) {
			appState.mainWindow.webContents.send("downloadPath", filePaths);
		}
	});

	ipcMain.on("select-location-secondary", async (event) => {
		const targetWindow = appState.secondaryWindow || appState.mainWindow || (event && event.sender && BrowserWindow.fromWebContents(event.sender));
		if (!targetWindow || targetWindow.isDestroyed()) return;
		const defaultPath = appState.config.downloadPath || app.getPath("downloads");
		const { canceled, filePaths } = await dialog.showOpenDialog(
			targetWindow,
			{ defaultPath, properties: ["openDirectory"] },
		);
		if (!canceled && filePaths.length > 0 && !targetWindow.isDestroyed()) {
			targetWindow.webContents.send(
				"downloadPath",
				filePaths,
			);
		}
	});

	ipcMain.on("get-directory", async () => {
		if (!appState.mainWindow) return;
		const defaultPath = appState.config.downloadPath || app.getPath("downloads");
		const { canceled, filePaths } = await dialog.showOpenDialog(
			appState.mainWindow,
			{ defaultPath, properties: ["openDirectory"] },
		);
		if (!canceled && filePaths.length > 0) {
			appState.mainWindow.webContents.send("directory-path", filePaths);
		}
	});

	ipcMain.handle("select-ytdlp-file", async () => {
		if (!appState.mainWindow) return null;
		const isWin = process.platform === "win32";
		const defaultPath = app.getPath("downloads");
		const { canceled, filePaths } = await dialog.showOpenDialog(
			appState.mainWindow,
			{
				defaultPath,
				properties: ["openFile"],
				filters: [
					{
						name: isWin ? "Executable (yt-dlp.exe)" : "Executable (yt-dlp)",
						extensions: isWin ? ["exe", "*"] : ["*"],
					},
					{ name: "All Files", extensions: ["*"] },
				],
			},
		);
		if (!canceled && filePaths.length > 0) {
			return filePaths[0];
		}
		return null;
	});

	ipcMain.handle("clipboard-read-text", async () => {
		try {
			return (await clipboard.readText()) || "";
		} catch (error) {
			console.error("Failed to read clipboard:", error);
			return "";
		}
	});

	ipcMain.handle("clipboard-write-text", async (_event, text) => {
		try {
			await clipboard.writeText(text || "");
			return true;
		} catch (error) {
			console.error("Failed to write clipboard:", error);
			return false;
		}
	});

	ipcMain.handle("get-cookies-path", () => {
		return path.join(USER_DATA_PATH, "cookies.txt");
	});

	ipcMain.on("useTray", (_event, enabled) => {
		appState.trayEnabled = enabled;
		if (enabled) createTray();
		else {
			appState.tray?.destroy();
			appState.tray = null;
		}
	});

	ipcMain.on("useGlobalHotkey", (_event, config) => {
		// Unregister whatever was previously registered
		if (appState.registeredHotkeyAccelerator) {
			globalShortcut.unregister(appState.registeredHotkeyAccelerator);
			appState.registeredHotkeyAccelerator = null;
		}
		if (!config || !config.enabled) return;

		const defaultAccel = process.platform === "darwin" ? "Cmd+Shift+D" : "Ctrl+Shift+D";
		const accelerator = config.accelerator || defaultAccel;

		try {
			globalShortcut.register(accelerator, async () => {
				const rawText = await clipboard.readText();
				const text = (rawText || "").trim();
				if (!appState.mainWindow || appState.mainWindow.isDestroyed()) return;

				if (appState.mainWindow.isMinimized()) appState.mainWindow.restore();
				appState.mainWindow.show();
				appState.mainWindow.focus();
				if (app.dock) app.dock.show();

				const wc = appState.mainWindow.webContents;
				if (!appState.indexPageIsOpen) {
					wc.once("did-finish-load", () => {
						appState.indexPageIsOpen = true;
						wc.send("navigate-view", "view-home");
						if (text) wc.send("link", text);
					});
					await appState.mainWindow.loadFile("html/index.html");
				} else {
					wc.send("navigate-view", "view-home");
					if (text) wc.send("link", text);
				}
			});
			appState.registeredHotkeyAccelerator = accelerator;
		} catch (error) {
			console.error("Failed to register global hotkey:", error);
		}
	});

	ipcMain.handle("get-registered-hotkey", () => {
		return appState.registeredHotkeyAccelerator;
	});

	ipcMain.on("progress", (_event, percentage) => {
		if (appState.mainWindow) appState.mainWindow.setProgressBar(percentage);
	});

	ipcMain.on("error_dialog", async (_event, message) => {
		const win = appState.mainWindow && !appState.mainWindow.isDestroyed() ? appState.mainWindow : null;
		const { response } = await dialog.showMessageBox(win, {
			type: "error",
			title: "Error",
			message: message,
			buttons: ["Ok", i18n("clickToCopy")],
		});
		if (response === 1) await clipboard.writeText(message);
	});

	ipcMain.handle("show-confirm-dialog", async (event, options = {}) => {
		const win =
			(event && event.sender && BrowserWindow.fromWebContents(event.sender)) ||
			(appState.mainWindow && !appState.mainWindow.isDestroyed()
				? appState.mainWindow
				: null);
		const { response } = await dialog.showMessageBox(win, {
			type: options.type || "question",
			message: options.message || "",
			buttons: options.buttons || [
				options.confirmLabel || "OK",
				options.cancelLabel || "Cancel",
			],
			defaultId: options.defaultId ?? 0,
			cancelId: options.cancelId ?? 1,
			title: options.title || "",
		});
		return response === (options.confirmIndex ?? 0);
	});

	ipcMain.handle("get-system-locale", async (_event) => {
		return isTestEnv ? "en" : app.getSystemLocale();
	});

	ipcMain.handle("get-translation", (_event, locale) => {
		const fallbackFile = path.join(__dirname, "translations", "en.json");
		const localeFile = path.join(
			__dirname,
			"translations",
			`${locale}.json`,
		);

		let fallbackData = {};
		try {
			fallbackData = JSON.parse(readFileSync(fallbackFile, "utf8"));
		} catch (error) {
			console.error("Could not parse default language file", error);
		}

		let localeData = {};
		if (locale && locale !== "en" && existsSync(localeFile)) {
			try {
				localeData = JSON.parse(readFileSync(localeFile, "utf8"));
			} catch (error) {
				console.error(`Could not parse ${localeFile}`, error);
			}
		}

		const mergedTranslations = { ...fallbackData, ...localeData };
		appState.loadedLanguage = mergedTranslations;
		syncFloatingDropWindow();
		if (appState.trayEnabled) {
			if (appState.tray) {
				appState.tray.destroy();
				appState.tray = null;
			}
			createTray();
		}

		return mergedTranslations;
	});

	ipcMain.handle("get-download-history", () =>
		appState.downloadHistory.getHistory(),
	);
	ipcMain.handle("add-to-history", (_, info) =>
		appState.downloadHistory.addDownload(info),
	);
	ipcMain.handle("get-download-stats", () =>
		appState.downloadHistory.getStats(),
	);
	ipcMain.handle("delete-history-item", (_, id) =>
		appState.downloadHistory.removeHistoryItem(id),
	);
	ipcMain.handle("clear-all-history", async () => {
		await appState.downloadHistory.clearHistory();
		appState.mainWindow.webContents.send("history:cleared");
		writeMainLog("info: action: history:cleared ok");
		return true;
	});
	ipcMain.handle("export-history-json", () =>
		appState.downloadHistory.exportAsJSON(),
	);
	ipcMain.handle("export-history-csv", () =>
		appState.downloadHistory.exportAsCSV(),
	);

	ipcMain.handle(
		"get-system-proxy",
		async (_event, targetUrl = "https://youtube.com") => {
			try {
				const proxyInfo =
					await session.defaultSession.resolveProxy(targetUrl);

				const rule = String(proxyInfo)
					.split(";")
					.map((s) => s.trim())
					.find((s) => s && s.toUpperCase() !== "DIRECT");

				if (!rule) {
					return null;
				}

				const [type, hostPort] = rule.split(/\s+/, 2);

				if (!type || !hostPort) {
					return null;
				}

				const protocol = {
					PROXY: "http://",
					HTTP: "http://",
					HTTPS: "https://",
					SOCKS: "socks5://",
					SOCKS5: "socks5://",
					SOCKS4: "socks4://",
				}[type.toUpperCase()];

				return protocol ? `${protocol}${hostPort}` : null;
			} catch (error) {
				console.error("Failed to get system proxy:", error);
				return null;
			}
		},
	);
}

function isZipBuild() {
	if (!app.isPackaged || platform() !== "win32") return false;

	const exeDir = path.dirname(app.getPath("exe"));

	const uninstallerPath = path.join(exeDir, "Uninstall YTDownloader.exe");

	return !existsSync(uninstallerPath);
}

