#!/usr/bin/env node
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function parseArgs(args) {
	const options = { latest: 3, prune: null };
	for (let i = 0; i < args.length; i++) {
		const flag = args[i];
		if (flag !== '--latest' && flag !== '--prune') throw new Error(`Unknown option: ${flag}`);
		if (i + 1 >= args.length) throw new Error(`Expected a value after ${flag}.`);
		const value = Number(args[++i]);
		if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${flag} must be a non-negative integer.`);
		options[flag === '--latest' ? 'latest' : 'prune'] = value;
	}
	return options;
}

function readExtractedFile(root, filename) {
	const pending = [root];
	while (pending.length) {
		const current = pending.pop();
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const fullPath = path.join(current, entry.name);
			if (entry.isDirectory()) pending.push(fullPath);
			else if (entry.isFile() && entry.name === filename) return fs.readFileSync(fullPath, 'utf8');
		}
	}
	throw new Error(`Archive is missing ${filename}.`);
}

function reportArchive(archive) {
	const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdownloader-report-'));
	try {
		execFileSync('unzip', ['-q', '-o', archive, '-d', tempDir], { stdio: 'pipe' });
		const manifest = JSON.parse(readExtractedFile(tempDir, 'manifest.json'));
		const log = readExtractedFile(tempDir, 'main.log');
		const appVersion = manifest.appVersion ?? manifest.version ?? 'unknown';
		const generatedAt = manifest.generatedAt ?? 'unknown';
		const errorLines = log.split(/\r?\n/)
			.filter((line) => /ERROR|error:/.test(line))
			.slice(0, 5)
			.map((line) => line.trim().slice(0, 200));
		console.log(`=== ${path.basename(archive)} appVersion=${appVersion} generatedAt=${generatedAt}`);
		for (const line of errorLines) console.log(line);
	} finally {
		fs.rmSync(tempDir, { recursive: true, force: true });
	}
}

try {
	const { latest, prune } = parseArgs(process.argv.slice(2));
	const inbox = process.env.LOG_INBOX || '/root/workspaces/system/logs/ytdownloader';
	const archives = fs.readdirSync(inbox, { withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.zip'))
		.map((entry) => {
			const file = path.join(inbox, entry.name);
			return { file, mtimeMs: fs.statSync(file).mtimeMs };
		})
		.sort((a, b) => b.mtimeMs - a.mtimeMs || a.file.localeCompare(b.file));
	const shown = archives.slice(0, latest);
	for (const archive of shown) reportArchive(archive.file);
	let pruned = 0;
	if (prune !== null) {
		for (const archive of archives.slice(prune)) {
			fs.unlinkSync(archive.file);
			pruned++;
		}
	}
	console.log(`REPORTS: ${archives.length} SHOWN: ${shown.length} PRUNED: ${pruned}`);
} catch (error) {
	console.error(`Error: ${error.message}`);
	process.exitCode = 1;
}
