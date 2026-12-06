const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("floatingDrop", {
	ready: () => ipcRenderer.send("floating-drop:window-ready"),
	add: (text) => ipcRenderer.send("floating-drop:add", text),
	open: () => ipcRenderer.send("floating-drop:open"),
	dragStart: () => ipcRenderer.send("floating-drop:drag-start"),
	dragEnd: () => ipcRenderer.send("floating-drop:drag-end"),
	menu: () => ipcRenderer.send("floating-drop:menu"),
	onState: (callback) => {
		ipcRenderer.on("floating-drop:state", (_event, state) => callback(state));
	},
	onResult: (callback) => {
		ipcRenderer.on("floating-drop:result", (_event, result) => callback(result));
	},
	onProgress: (callback) => {
		ipcRenderer.on("floating-drop:progress", (_event, progress) => callback(progress));
	},
	onQueue: (callback) => {
		ipcRenderer.on("floating-drop:queue", (_event, queue) => callback(queue));
	},
});
