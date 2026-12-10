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
	const script = powerShellCleanup({ dir: 'C:\\Users\\A\\YTDownloader', shortcuts: ['C:\\Desktop\\YTDownloader.lnk', 'C:\\Start Menu\\YTDownloader.lnk'], logPath: 'C:\\Temp\\cleanup.log' });
	expect(script).toContain('DeleteDirectory');
	expect(script).toContain('SendToRecycleBin');
	expect(script.match(/Remove-Item -LiteralPath/g)).toHaveLength(3);
	expect(script).toContain("if (Test-Path -LiteralPath 'C:\\Desktop\\YTDownloader.lnk') { Remove-Item -LiteralPath 'C:\\Desktop\\YTDownloader.lnk' -Force -ErrorAction SilentlyContinue }");
	expect(script).toContain('cleanup dir-ok');
	expect(script).toContain('cleanup dir-failed');
	expect(script).toContain('C:\\Temp\\cleanup.log');
	expect(script.match(/try \{/g)).toHaveLength(10);
	expect(script).toContain("try { Add-Content -LiteralPath 'C:\\Temp\\cleanup.log' -Value 'cleanup ok' -ErrorAction Stop } catch {}");
});

test('generates one shortcut fallback per shortcut', () => {
	const script = powerShellCleanup({ dir: null, shortcuts: ['a.lnk', 'b.lnk'], logPath: 'l' });
	expect(script.match(/Remove-Item -LiteralPath/g)).toHaveLength(2);
	expect(script).toContain("if (Test-Path -LiteralPath 'a.lnk') { Remove-Item -LiteralPath 'a.lnk' -Force -ErrorAction SilentlyContinue }");
	expect(script).toContain("if (Test-Path -LiteralPath 'b.lnk') { Remove-Item -LiteralPath 'b.lnk' -Force -ErrorAction SilentlyContinue }");
});

test('omits directory removal when dir is null', () => {
	const script = powerShellCleanup({ dir: null, shortcuts: [], logPath: 'C:\\Temp\\cleanup.log' });
	expect(script).not.toContain('-Recurse -Force');
});
