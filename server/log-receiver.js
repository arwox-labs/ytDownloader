const http = require("http");
const fs = require("fs");
const path = require("path");

const MAX_BODY_BYTES = 2 * 1024 * 1024;

function sendJson(response, status, value) {
	const body = JSON.stringify(value);
	response.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
	response.end(body);
}

const server = http.createServer((request, response) => {
	if (request.method === "GET" && request.url === "/health") {
		return sendJson(response, 200, { ok: true });
	}
	if (request.method !== "POST" || request.url !== "/upload") {
		request.resume();
		return sendJson(response, 400, { ok: false, error: "invalid request" });
	}
	const id = request.headers["x-report-id"];
	if (typeof id !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
		request.resume();
		return sendJson(response, 400, { ok: false, error: "invalid report id" });
	}
	const chunks = [];
	let size = 0;
	let rejected = false;
	request.on("data", (chunk) => {
		if (rejected) return;
		size += chunk.length;
		if (size > MAX_BODY_BYTES) {
			rejected = true;
			chunks.length = 0;
			sendJson(response, 413, { ok: false, error: "body too large" });
			return;
		}
		chunks.push(chunk);
	});
	request.on("end", () => {
		if (rejected || response.writableEnded) return;
		const inbox = process.env.LOG_INBOX || "/tmp/ytdownloader-logs";
		fs.mkdir(inbox, { recursive: true }, (mkdirError) => {
			if (mkdirError) return sendJson(response, 400, { ok: false, error: "cannot store archive" });
			fs.writeFile(path.join(inbox, `${id}.zip`), Buffer.concat(chunks), { flag: "wx" }, (writeError) => {
				if (writeError) return sendJson(response, 400, { ok: false, error: "cannot store archive" });
				sendJson(response, 200, { ok: true, id });
			});
		});
	});
});

server.listen(Number(process.env.PORT) || 8787, process.env.HOST || "127.0.0.1");
