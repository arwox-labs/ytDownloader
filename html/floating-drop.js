const basket = window.floatingDrop;
const target = document.getElementById("floatingDropTarget");
const title = document.getElementById("floatingDropTitle");
const count = document.getElementById("floatingDropCount");
const dropStatus = document.getElementById("floatingDropStatus");
let labels = {};

basket.onState((state) => {
	labels = state.labels;
	title.textContent = labels.title;
	target.title = labels.open;
	target.setAttribute("aria-label", `${labels.open} (${state.count})`);
	count.textContent = String(state.count);
	if (dropStatus.dataset.result) dropStatus.textContent = labels[dropStatus.dataset.result] || "";
	document.documentElement.style.setProperty("--basket-opacity", String(state.opacity));
});

basket.onResult((result) => {
	dropStatus.dataset.result = result;
	dropStatus.textContent = labels[result] || "";
});

target.addEventListener("click", () => basket.open());
target.addEventListener("dragover", (event) => {
	event.preventDefault();
	if (!event.dataTransfer) return;
	event.dataTransfer.dropEffect = "copy";
	target.dataset.dragging = "";
});
target.addEventListener("dragleave", (event) => {
	if (!target.contains(event.relatedTarget)) delete target.dataset.dragging;
});
target.addEventListener("drop", (event) => {
	event.preventDefault();
	delete target.dataset.dragging;
	const uriList = event.dataTransfer?.getData("text/uri-list") || "";
	const uri = uriList.split(/\r?\n/).map((line) => line.trim())
		.filter((line) => line && !line.startsWith("#")).join("\n");
	basket.add(uri || event.dataTransfer?.getData("text/plain") || "");
});

document.addEventListener("dragover", (event) => event.preventDefault());
document.addEventListener("drop", (event) => event.preventDefault());
basket.ready();
