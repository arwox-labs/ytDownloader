'use strict';

const path = require('path');

function collectLegacyTargets({ platform, localAppData, portableFile, desktopDir, startMenuDir, exists } = {}) {
	try {
		if (platform !== 'win32' || typeof localAppData !== 'string' || !localAppData ||
			typeof portableFile !== 'string' || typeof desktopDir !== 'string' ||
			typeof startMenuDir !== 'string' || typeof exists !== 'function') {
			return { dir: null, shortcuts: [] };
		}

		const dir = path.join(localAppData, 'Programs', 'YTDownloader');
		const portablePath = path.resolve(portableFile);
		const resolvedDir = path.resolve(dir);
		const relativePortablePath = path.relative(resolvedDir, portablePath);
		const portableInsideDir = relativePortablePath === '' ||
			(!relativePortablePath.startsWith(`..${path.sep}`) && relativePortablePath !== '..' && !path.isAbsolute(relativePortablePath));

		if (portableInsideDir || !exists(dir)) return { dir: null, shortcuts: [] };

		const shortcuts = [
			path.join(desktopDir, 'YTDownloader.lnk'),
			path.join(startMenuDir, 'YTDownloader.lnk')
		].filter(target => exists(target));
		return { dir, shortcuts };
	} catch (_) {
		return { dir: null, shortcuts: [] };
	}
}

function powerShellCleanup({ dir, shortcuts, logPath } = {}) {
	const quote = value => String(value).replace(/'/g, "''");
	const lines = [];
	for (const shortcut of Array.isArray(shortcuts) ? shortcuts : []) {
		lines.push(`try { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('${quote(shortcut)}', [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin) } catch { try { Add-Content -LiteralPath '${quote(logPath)}' -Value ('cleanup warn=' + $_.Exception.Message) -ErrorAction Stop } catch {} }`);
		lines.push(`if (Test-Path -LiteralPath '${quote(shortcut)}') { Remove-Item -LiteralPath '${quote(shortcut)}' -Force -ErrorAction SilentlyContinue }`);
	}
	if (dir) {
		lines.push(`try { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('${quote(dir)}', [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin, [Microsoft.VisualBasic.FileIO.UICancelOption]::ThrowException) } catch { }`);
		lines.push(`if (Test-Path -LiteralPath '${quote(dir)}') { try { Remove-Item -LiteralPath '${quote(dir)}' -Recurse -Force -ErrorAction Stop } catch { try { Add-Content -LiteralPath '${quote(logPath)}' -Value ('cleanup error=' + $_.Exception.Message) -ErrorAction Stop } catch {} } }`);
		lines.push(`if (-not (Test-Path -LiteralPath '${quote(dir)}')) { try { Add-Content -LiteralPath '${quote(logPath)}' -Value 'cleanup dir-ok' -ErrorAction Stop } catch {} } else { try { Add-Content -LiteralPath '${quote(logPath)}' -Value 'cleanup dir-failed' -ErrorAction Stop } catch {} }`);
	}
	lines.push(`try { Add-Content -LiteralPath '${quote(logPath)}' -Value 'cleanup ok' -ErrorAction Stop } catch {}`);
	lines.push('Remove-Item -Path $MyInvocation.MyCommand.Path -Force');
	return lines.join('\n');
}

module.exports = { collectLegacyTargets, powerShellCleanup };
