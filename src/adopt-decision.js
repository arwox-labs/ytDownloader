const path = require("path");

function chooseAdoptTarget({ currentExe, desktopPath, desktopFiles, storedPath }) {
	try {
		const files = Array.isArray(desktopFiles) ? desktopFiles : [];
		const basename = (value) => path.win32.basename(value || "");
		const currentName = basename(currentExe);
		const storedName = storedPath ? basename(storedPath) : "";
		const selected = files.find((name) => name.toLowerCase() === currentName.toLowerCase())
			|| files.find((name) => storedName && name.toLowerCase() === storedName.toLowerCase())
			|| files.filter((name) => /^ytdownloader.*\.exe$/i.test(name)).sort((a, b) => a.localeCompare(b))[0];
		if (!selected) return { action: "none", reason: "no-desktop-exe" };
		const target = /^[A-Za-z]:[\\/]/.test(desktopPath)
			? path.win32.join(desktopPath, selected)
			: path.join(desktopPath, selected);
		if (target === currentExe) return { action: "none", reason: "same-path" };
		return { action: "copy", target };
	} catch (_) {
		return { action: "none", reason: "no-desktop-exe" };
	}
}

module.exports = { chooseAdoptTarget };
