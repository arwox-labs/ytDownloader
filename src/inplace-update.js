'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

async function fetchLatestJson({ url, fetchImpl = globalThis.fetch }) {
	try {
		const response = await fetchImpl(url);
		if (!response.ok) throw new Error(`latest.json request failed: ${response.status}`);
		const data = await response.json();
		const asset = data.asset;
		if (typeof data.version !== 'string' || typeof asset !== 'string' ||
			typeof data.sha512 !== 'string' || !Number.isFinite(data.size)) {
			throw new Error('latest.json is missing required update metadata');
		}
		return {
			ok: true,
			version: data.version,
			asset,
			sha512: data.sha512,
			size: data.size,
			url: new URL(asset, url).href
		};
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : String(error) };
	}
}

function sha512Base64(buffer) {
	return crypto.createHash('sha512').update(buffer).digest('base64');
}

function sha256Hex(buffer) {
	return crypto.createHash('sha256').update(buffer).digest('hex');
}

function verifyAsset({ bytes, sha512, size }) {
	if (bytes.length !== size) return { ok: false, reason: 'size' };
	if (sha512Base64(bytes) !== sha512) return { ok: false, reason: 'sha512' };
	return { ok: true };
}

function psQuote(value) {
	return `'${String(value).replaceAll("'", "''")}'`;
}

function buildHelperScript({ target, staged, backup, sha256, logPath, waitPid, timeoutSec }) {
	const timeout = Math.max(0, Math.floor(timeoutSec));
	const qTarget = psQuote(target);
	const qStaged = psQuote(staged);
	const qBackup = psQuote(backup);
	const qLog = psQuote(logPath);
	return `param()\n$ErrorActionPreference = 'Stop'\nAdd-Content -LiteralPath ${qLog} -Value \"helper start pid=$PID wait=${Number(waitPid)}\"\n$target = ${qTarget}\n$staged = ${qStaged}\n$backup = ${qBackup}\n$logPath = ${qLog}\n$sha256 = ${psQuote(sha256)}\n$deadline = (Get-Date).AddSeconds(${timeout})\ntry {\n  try { $p = Get-Process -Id ${Number(waitPid)} -ErrorAction Stop; Wait-Process -Id $p.Id -Timeout ${timeout} -ErrorAction SilentlyContinue } catch {}\n  $opened = $false\n  while ((Get-Date) -lt $deadline) {\n    try { $stream = [System.IO.File]::Open($target, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None); $stream.Dispose(); $opened = $true; break } catch { Start-Sleep -Milliseconds 500 }\n  }\n  if (-not $opened) { throw 'target remained locked' }\n  [System.IO.File]::Replace(${qStaged}, ${qTarget}, ${qBackup})\n  $got = (Get-FileHash -LiteralPath ${qTarget} -Algorithm SHA256).Hash.ToLower()\n  if ((Get-Item -LiteralPath ${qTarget}).Length -eq 0) { $got = 'empty-file' }\n  if ($got -ne ${psQuote(sha256)}) { [System.IO.File]::Replace(${qBackup}, ${qTarget}, $null); Add-Content -LiteralPath ${qLog} -Value \"replace error=hash rollback=ok expected=${sha256} got=$got\"; exit 3 }\n  Start-Process -FilePath $target\n  Add-Type -AssemblyName Microsoft.VisualBasic\n  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($backup, [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)\n  Add-Content -LiteralPath $logPath -Value ('replace ok ' + $sha256)\n} catch {\n  Add-Content -LiteralPath $logPath -Value ('replace error=' + $_.Exception.Message)\n}\nRemove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force\n`;
}

function recoverPlan({ target, files }) {
	const basename = path.basename(target);
	const backup = files.find((file) => path.basename(file).startsWith(`${basename}.old-`));
	if (!backup) return { action: 'none', backup: undefined };
	if (!fs.existsSync(target)) return { action: 'restore-backup', backup };
	return { action: 'recycle-backup', backup };
}

module.exports = { fetchLatestJson, sha512Base64, sha256Hex, verifyAsset, buildHelperScript, recoverPlan };
