const { test, expect } = require('@playwright/test');
const path = require('path');
const { collectLegacyTargets, powerShellCleanup } = require('../src/legacy-cleanup');

test('collects installed directory and existing desktop shortcut', () => {
	const existing = new Set([
		path.join('/local', 'Programs', 'YTDownloader'),
		path.join('/desktop', 'YTDownloader.lnk')
	]);
	expect(collectLegacyTargets({
		platform: 'win32', localAppData: '/local', portableFile: '/portable/YTDownloader.exe',
		desktopDir: '/desktop', startMenuDir: '/start', exists: target => existing.has(target)
	})).toEqual({
		dir: path.join('/local', 'Programs', 'YTDownloader'),
		shortcuts: [path.join('/desktop', 'YTDownloader.lnk')]
	});
});

test('rejects a portable executable inside the legacy directory', () => {
	const dir = path.join('/local', 'Programs', 'YTDownloader');
	expect(collectLegacyTargets({
		platform: 'win32', localAppData: '/local', portableFile: path.join(dir, 'YTDownloader.exe'),
		desktopDir: '/desktop', startMenuDir: '/start', exists: () => true
	})).toEqual({ dir: null, shortcuts: [] });
});

test('rejects non-Windows platforms', () => {
	expect(collectLegacyTargets({
		platform: 'linux', localAppData: '/local', portableFile: '/portable/app.exe',
		desktopDir: '/desktop', startMenuDir: '/start', exists: () => true
	})).toEqual({ dir: null, shortcuts: [] });
});

test('rejects missing local app data', () => {
	expect(collectLegacyTargets({
		platform: 'win32', portableFile: '/portable/app.exe', desktopDir: '/desktop',
		startMenuDir: '/start', exists: () => true
	})).toEqual({ dir: null, shortcuts: [] });
});

test('rejects an absent legacy directory', () => {
	expect(collectLegacyTargets({
		platform: 'win32', localAppData: '/local', portableFile: '/portable/app.exe',
		desktopDir: '/desktop', startMenuDir: '/start', exists: () => false
	})).toEqual({ dir: null, shortcuts: [] });
});

test('generates per-target recycle-bin deletion and success logging', () => {
	const script = powerShellCleanup({ dir: 'C:\\Users\\A\\YTDownloader', shortcuts: ['C:\\Desktop\\YTDownloader.lnk'], logPath: 'C:\\Temp\\cleanup.log' });
	expect(script).toContain('DeleteDirectory');
	expect(script).toContain('SendToRecycleBin');
	expect(script).toContain('Remove-Item');
	expect(script).toContain('cleanup dir-ok');
	expect(script).toContain('cleanup dir-failed');
	expect(script).toContain('C:\\Temp\\cleanup.log');
	expect(script.match(/try \{/g)).toHaveLength(3);
	expect(script).toContain("Add-Content -LiteralPath 'C:\\Temp\\cleanup.log' -Value 'cleanup ok'");
});

test('omits directory removal when dir is null', () => {
	const script = powerShellCleanup({ dir: null, shortcuts: [], logPath: 'C:\\Temp\\cleanup.log' });
	expect(script).not.toContain('-Recurse -Force');
});
