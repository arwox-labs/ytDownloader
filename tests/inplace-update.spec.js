'use strict';

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
	fetchLatestJson,
	sha512Base64,
	sha256Hex,
	verifyAsset,
	buildHelperScript,
	recoverPlan
} = require('../src/inplace-update');

test('fetchLatestJson resolves the asset against latest.json URL', async () => {
	const result = await fetchLatestJson({
		url: 'https://updates.example/releases/latest.json',
		fetchImpl: async () => ({ ok: true, json: async () => ({ version: '2.0', asset: 'app.exe', sha512: 'abc', size: 12 }) })
	});
	expect(result).toEqual({ ok: true, version: '2.0', asset: 'app.exe', sha512: 'abc', size: 12, url: 'https://updates.example/releases/app.exe' });
});

test('fetchLatestJson reports request failures', async () => {
	const result = await fetchLatestJson({ url: 'https://updates.example/latest.json', fetchImpl: async () => ({ ok: false, status: 503 }) });
	expect(result.ok).toBe(false);
	expect(result.error).toContain('503');
});

test('hash helpers return SHA-512 base64 and SHA-256 hex', () => {
	const bytes = Buffer.from('asset');
	expect(sha512Base64(bytes)).toBe(require('node:crypto').createHash('sha512').update(bytes).digest('base64'));
	expect(sha256Hex(bytes)).toBe(require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
});

test('verifyAsset accepts matching size and digest', () => {
	const bytes = Buffer.from('asset');
	expect(verifyAsset({ bytes, size: bytes.length, sha512: sha512Base64(bytes) })).toEqual({ ok: true });
});

test('verifyAsset reports size and digest mismatches', () => {
	const bytes = Buffer.from('asset');
	expect(verifyAsset({ bytes, size: bytes.length + 1, sha512: sha512Base64(bytes) })).toEqual({ ok: false, reason: 'size' });
	expect(verifyAsset({ bytes, size: bytes.length, sha512: 'bad' })).toEqual({ ok: false, reason: 'sha512' });
});

test('recoverPlan selects restore, recycle, or no backup', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inplace-update-'));
	try {
		const target = path.join(dir, 'app.exe');
		const backup = path.join(dir, 'app.exe.old-123');
		fs.writeFileSync(backup, 'old');
		expect(recoverPlan({ target, files: [backup] })).toEqual({ action: 'restore-backup', backup });
		fs.writeFileSync(target, 'new');
		expect(recoverPlan({ target, files: [backup] })).toEqual({ action: 'recycle-backup', backup });
		expect(recoverPlan({ target, files: [] })).toEqual({ action: 'none', backup: undefined });
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

test('helper script replaces staged target in order and recycles backup', () => {
	const script = buildHelperScript({ target: 'C:\\app\\app.exe', staged: 'C:\\app\\app.new', backup: 'C:\\app\\app.old-1', size: 123, logPath: 'C:\\app\\update.log', waitPid: 123, timeoutSec: 30 });
	expect(script).toContain("[System.IO.File]::Replace('C:\\app\\app.new', 'C:\\app\\app.exe', 'C:\\app\\app.old-1')");
	expect(script).toContain('SendToRecycleBin');
	expect(script).toContain('Microsoft.VisualBasic.FileIO.RecycleOption');
	expect(script).not.toContain('System.IO.FileIO');
	expect(script).toContain('Move-Item');
	expect(script).not.toContain(', $null)');
	expect(script).toContain('.Length');
	expect(script).not.toContain('Get-FileHash');
});
