#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const registryPath = path.join(root, 'tests', 'registry.json');
const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
const entries = Object.entries(registry.features);

if (process.argv[2] === '--list') {
	for (const [feature, item] of entries) console.log(`${feature} ${item.spec}`);
	process.exit(0);
}

const input = process.argv[2];
if (!input) {
	console.error('Usage: node scripts/test-guard.js <new-spec-path> | --list');
	process.exit(1);
}

const spec = path.isAbsolute(input) ? path.relative(root, input) : input;
const normalized = spec.split(path.sep).join('/');
if (entries.some(([, item]) => item.spec === normalized)) {
	console.log(`OK ${normalized}`);
	process.exit(0);
}

const absoluteSpec = path.resolve(root, normalized);
if (!fs.existsSync(absoluteSpec) || !fs.statSync(absoluteSpec).isFile()) {
	console.error(`FAIL unregistered: ${normalized}`);
	process.exit(1);
}

function titles(file) {
	const source = fs.readFileSync(file, 'utf8');
	const found = new Set();
	const pattern = /\btest\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g;
	for (const match of source.matchAll(pattern)) found.add(match[2]);
	return found;
}

const newTitles = titles(absoluteSpec);
for (const [, item] of entries) {
	const existingPath = path.resolve(root, item.spec);
	if (!fs.existsSync(existingPath)) continue;
	const shared = [...newTitles].filter(title => titles(existingPath).has(title)).length;
	if (shared >= 2) {
		console.error(`FAIL duplicate: ${item.spec} shares ${shared} test titles with ${normalized}`);
		process.exit(1);
	}
}

console.log(`OK ${normalized}`);
