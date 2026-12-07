const basket = window.floatingDrop;
const target = document.querySelector(".basket");
const fdNumber = document.getElementById("fdNumber");
const fdIcon = document.getElementById("fdIcon");
const fdSpeed = document.getElementById("fdSpeed");
const fdTrack = document.getElementById("fdTrack");
const fdFill = fdTrack.querySelector("#fdFill");
const fdGrip = document.getElementById("fdGrip");
const fdWaiting = document.getElementById("fdWaiting");
const fdActive = document.getElementById("fdActive");
const fdDone = document.getElementById("fdDone");

const icons = {
	accepted: {
		duration: 900,
		shape: '<circle cx="8" cy="8" r="6.5" fill="#22c55e"/><path d="M5 8h6M8 5v6" stroke="#0d131b" stroke-width="1.5" stroke-linecap="round"/>',
	},
	duplicate: {
		duration: 1200,
		shape: '<g stroke="#fbbf24" stroke-width="1.5"><rect x="2" y="2" width="8" height="8" rx="1" fill="none"/><rect x="6" y="6" width="8" height="8" rx="1" fill="#0d131b"/></g>',
	},
	invalid: {
		duration: 1500,
		shape: '<path d="M8 1.5 15 14H1Z" fill="#ef4444" stroke-linejoin="round"/><path d="m6.5 7 3 3m0-3-3 3" stroke="#0d131b" stroke-width="1.5" stroke-linecap="round"/>',
	},
	done: {
		shape: '<circle cx="8" cy="8" r="6.5" fill="#22c55e"/><path d="m5 8 2 2 4-4" fill="none" stroke="#0d131b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
	},
};

let count = 0;
let progress = null;
let queue = null;
let activeIcon;
let iconTimer;
let startX;
let startY;
let dragging = false;
let clickCount = 0;
let clickTimer;

function clearIcon() {
	clearTimeout(iconTimer);
	iconTimer = undefined;
	activeIcon = undefined;
	fdIcon.innerHTML = "";
}

function showIcon(name) {
	if (!Object.hasOwn(icons, name)) return;
	const { duration, shape } = icons[name];
	clearIcon();
	activeIcon = name;
	fdIcon.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${shape}</svg>`;
	if (duration) iconTimer = setTimeout(clearIcon, duration);
}

function renderQueue() {
	const toText = (value) =>
		Number.isInteger(value) && value >= 0 ? String(value) : "—";
	const known = queue !== null && typeof queue === "object";
	const waiting = known
		? toText(typeof queue.total === "number" ? queue.total : queue.waiting)
		: "—";
	fdWaiting.querySelector("b").textContent = waiting;
	fdActive.querySelector("b").textContent = known ? toText(queue.active) : "—";
	fdDone.querySelector("b").textContent = known ? toText(queue.done) : "—";
}

function render() {
	if (progress && progress.done !== true) {
		fdNumber.textContent = Math.round(progress.percent) + "%";
		fdFill.style.width = progress.percent + "%";
		fdSpeed.textContent = progress.speed || "";
	} else {
		fdNumber.textContent = String(count);
		fdSpeed.textContent = "";
		fdFill.style.width = progress?.done ? "100%" : "0%";
	}
	renderQueue();
}

function updateProgress(nextProgress, isProgressEvent = false) {
	const wasDone = progress?.done === true;
	progress = nextProgress;
	render();
	if (progress?.done === true) {
		if (!wasDone || isProgressEvent) showIcon("done");
	} else if (activeIcon === "done") {
		clearIcon();
	}
}

basket.onState((state) => {
	count = state.count;
	queue = state.queue ?? null;
	if (typeof state.total === "number") {
		queue = { ...(queue || { waiting: 0, active: 0, done: 0 }), total: state.total };
		renderQueue();
	}
	document.documentElement.style.setProperty("--basket-opacity", String(state.opacity));
	if (Number.isFinite(state.scale)) {
		document.documentElement.style.setProperty("--fd-scale", String(state.scale));
	}
	updateProgress(state.progress);
	renderQueue();
});

basket.onResult((result) => {
	showIcon(result === "added" ? "accepted" : result);
});

basket.onProgress?.((nextProgress) => updateProgress(nextProgress, true));

basket.onQueue?.((nextQueue) => {
	queue = nextQueue;
	renderQueue();
});

target.addEventListener("pointerdown", (event) => {
	startX = event.screenX;
	startY = event.screenY;
	dragging = false;
	basket.dragStart();
});
target.addEventListener("pointermove", (event) => {
	if (Math.hypot(event.screenX - startX, event.screenY - startY) > 3) dragging = true;
});
target.addEventListener("pointerup", (event) => {
	basket.dragEnd();
	if (dragging) {
		dragging = false;
		clickCount = 0;
		clearTimeout(clickTimer);
		return;
	}
	if (fdGrip.contains(event.target)) {
		clickCount = 0;
		clearTimeout(clickTimer);
		return;
	}
	if (Math.hypot(event.screenX - startX, event.screenY - startY) >= 4) return;
	clickCount += 1;
	if (clickCount === 2) {
		basket.open();
		clickCount = 0;
		clearTimeout(clickTimer);
	} else {
		clickTimer = setTimeout(() => { clickCount = 0; }, 400);
	}
});
fdGrip.addEventListener("dblclick", (event) => {
	event.preventDefault();
	event.stopPropagation();
	if (!dragging) basket.dragStart();
});
window.addEventListener("pointercancel", () => {
	basket.dragEnd();
	dragging = false;
});
window.addEventListener("blur", () => basket.dragEnd());
document.addEventListener("visibilitychange", () => {
	if (document.hidden) basket.dragEnd();
});
target.addEventListener("contextmenu", (event) => {
	event.preventDefault();
	basket.menu();
});
target.addEventListener("dragover", (event) => {
	event.preventDefault();
	if (!event.dataTransfer) return;
	event.dataTransfer.dropEffect = "copy";
	target.classList.add("is-dragging");
});
target.addEventListener("dragleave", (event) => {
	if (!target.contains(event.relatedTarget)) target.classList.remove("is-dragging");
});
target.addEventListener("drop", (event) => {
	event.preventDefault();
	target.classList.remove("is-dragging");
	const uriList = event.dataTransfer?.getData("text/uri-list") || "";
	const uri = uriList.split(/\r?\n/).map((line) => line.trim())
		.filter((line) => line && !line.startsWith("#")).join("\n");
	basket.add(uri || event.dataTransfer?.getData("text/plain") || "");
});

document.addEventListener("dragover", (event) => event.preventDefault());
document.addEventListener("drop", (event) => event.preventDefault());
basket.ready();
