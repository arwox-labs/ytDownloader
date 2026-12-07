#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');

function usage() {
	console.log('Usage: node scripts/release-prune.js [--keep <n>]');
	console.log('Keep the latest <n> published releases (default: 2).');
}

function parseKeep(args) {
	let keep = 2;
	for (let i = 0; i < args.length; i++) {
		if (args[i] === '--help' || args[i] === '-h') return null;
		if (args[i] !== '--keep' || i + 1 >= args.length) throw new Error('Expected --keep <n>.');
		keep = Number(args[++i]);
		if (!Number.isSafeInteger(keep) || keep < 1) throw new Error('--keep must be a positive integer.');
	}
	return keep;
}

function runGh(args) {
	const result = spawnSync('gh', args, { encoding: 'utf8' });
	if (result.error && result.error.code === 'ENOENT') {
		console.error('Error: gh is not available on PATH.');
		process.exit(2);
	}
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error((result.stderr || `gh exited with ${result.status}`).trim());
	return result.stdout;
}

try {
	const keep = parseKeep(process.argv.slice(2));
	if (keep === null) {
		usage();
		process.exit(0);
	}
	const releases = JSON.parse(runGh(['release', 'list', '--limit', '100', '--json', 'tagName,createdAt,isLatest,isDraft']));
	if (!Array.isArray(releases)) throw new Error('Expected gh release list to return an array.');
	const published = releases.filter((release) => !release.isDraft);
	const ordered = published.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
	const retained = new Set(ordered.slice(0, keep).map((release) => release.tagName));
	for (const release of published) {
		if (release.isLatest) retained.add(release.tagName);
	}
	let deleted = 0;
	for (const release of ordered) {
		if (retained.has(release.tagName) || release.isLatest || !release.tagName) continue;
		runGh(['release', 'delete', release.tagName, '--yes', '--cleanup-tag=false']);
		console.log(`DELETED ${release.tagName}`);
		deleted++;
	}
	console.log(`KEEP=${retained.size} DELETED=${deleted}`);
} catch (error) {
	console.error(`Error: ${error.message}`);
	process.exitCode = 1;
}
