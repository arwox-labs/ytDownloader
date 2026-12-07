'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

const LOCK_ROOT = '/root/workspaces/projects/.agent-work/out';

function readProcesses() {
	return execFileSync('ps', ['-eo', 'pid,etime,etimes,args'], { encoding: 'utf8' })
		.split('\n').slice(1).map((line) => {
			const match = line.trim().match(/^(\d+)\s+(\S+)\s+(\d+)\s+(.+)$/);
			return match ? { pid: Number(match[1]), etime: match[2], etimes: Number(match[3]), args: match[4] } : null;
		}).filter(Boolean);
}

function isTarget(proc) { return /codex\s+exec|\.runner-/.test(proc.args); }

function walkLocks(dir, depth, found) {
	if (depth < 0) return;
	let entries;
	try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
	for (const entry of entries) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isFile() && entry.name.endsWith('.lock')) found.push({ path: fullPath, type: 'lock' });
		if (entry.isDirectory() && /^\.runner-.*\.sh$/.test(entry.name)) found.push({ path: fullPath, type: 'runner' });
		if (entry.isDirectory() && depth > 0) walkLocks(fullPath, depth - 1, found);
	}
}

function lockPid(filePath) {
	const namePid = path.basename(filePath).match(/(?:^|[^\d])(\d+)(?:[^\d]|$)/);
	let content = '';
	try { content = fs.readFileSync(filePath, 'utf8'); } catch { return namePid ? Number(namePid[1]) : null; }
	const contentPid = content.match(/(?:^|\D)(\d{1,10})(?:\D|$)/);
	return namePid ? Number(namePid[1]) : contentPid ? Number(contentPid[1]) : null;
}

async function run(options = {}) {
	const maxAgeSec = options.maxAgeSec ?? 1200;
	const maxParallel = options.maxParallel ?? 5;
	const read = options.readProcesses || readProcesses;
	const kill = options.kill || process.kill.bind(process);
	const wait = options.sleep || ((ms) => delay(ms));
	const now = options.now || Date.now;
	const report = { killed: [], lock: [], kept: [], overLimit: [], over3600: [], staleRunners: [] };
	const protectedPids = new Set([process.pid, process.ppid]);
	let processes = read();
	const targets = processes.filter(isTarget);
	const codex = targets.filter((proc) => /codex\s+exec/.test(proc.args));
	const stale = targets.filter((proc) => proc.etimes > maxAgeSec || proc.etimes > 3600);
	report.over3600 = stale.filter((proc) => proc.etimes > 3600).map((proc) => proc.pid);
	const selected = new Map(stale.map((proc) => [proc.pid, proc]));
	if (codex.length > maxParallel) {
		const excess = codex.slice().sort((a, b) => b.etimes - a.etimes).slice(0, codex.length - maxParallel);
		for (const proc of excess) { report.overLimit.push(proc.pid); selected.set(proc.pid, proc); }
	}
	const candidates = [...selected.values()].filter((proc) => !protectedPids.has(proc.pid));
	for (const proc of candidates) {
		try { kill(proc.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') report.kept.push(proc.pid); }
	}
	if (candidates.length) await wait(3000);
	processes = read();
	for (const proc of candidates) {
		if (!processes.some((current) => current.pid === proc.pid && isTarget(current))) { report.killed.push(proc.pid); continue; }
		try { kill(proc.pid, 'SIGKILL'); report.killed.push(proc.pid); }
		catch (error) { if (error.code === 'ESRCH') report.killed.push(proc.pid); else report.kept.push(proc.pid); }
	}
	const files = [];
	walkLocks(options.lockRoot || LOCK_ROOT, 2, files);
	const livePids = new Set(processes.map((proc) => proc.pid));
	for (const entry of files) {
		let stats;
		try { stats = fs.statSync(entry.path); } catch { continue; }
		if ((now() - stats.mtimeMs) / 1000 <= maxAgeSec) continue;
		if (entry.type === 'runner') { report.staleRunners.push(entry.path); continue; }
		const pid = lockPid(entry.path);
		if (!pid || livePids.has(pid)) { report.kept.push(entry.path); continue; }
		try { fs.unlinkSync(entry.path); report.lock.push(entry.path); } catch { report.kept.push(entry.path); }
	}
	report.killed = [...new Set(report.killed)];
	report.kept = [...new Set(report.kept)];
	return report;
}

if (require.main === module) {
	run().then((report) => {
		console.log(`GUARD killed=${report.killed.length} lock=${report.lock.length} kept=${report.kept.length}`);
		process.exitCode = report.killed.length || report.lock.length ? 2 : 0;
	}).catch((error) => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { run };
