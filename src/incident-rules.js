function classifyIncident({ code, isCancelled = false, isQuitting = false }) {
	if (isCancelled || code === -3 || code === "cancelled") return { incident: false, reason: "cancelled" };
	if (isQuitting) return { incident: false, reason: "quitting" };
	if (Number(code) !== 0) return { incident: true, reason: "failure" };
	return { incident: false, reason: "ok" };
}

function compareVersions(a, b) {
	const left = String(a).split(/[.+-]/).map((part) => /^\d+$/.test(part) ? Number(part) : 0);
	const right = String(b).split(/[.+-]/).map((part) => /^\d+$/.test(part) ? Number(part) : 0);
	const length = Math.max(left.length, right.length);
	for (let index = 0; index < length; index++) {
		const difference = (left[index] || 0) - (right[index] || 0);
		if (difference !== 0) return difference < 0 ? -1 : 1;
	}
	return 0;
}

module.exports = { classifyIncident, compareVersions };
