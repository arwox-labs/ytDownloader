function canShowWidget({ enabled, ready, quitting, hidden } = {}) {
	return enabled === true && ready === true && !quitting && !hidden;
}

function trayShowAction({ enabled } = {}) {
	const allowed = enabled === true;
	return { allowed, hidden: !allowed };
}

function afterSettingsChange({ hidden, enabled } = {}) {
	return enabled === true ? false : hidden;
}

exports.canShowWidget = canShowWidget;
exports.trayShowAction = trayShowAction;
exports.afterSettingsChange = afterSettingsChange;
