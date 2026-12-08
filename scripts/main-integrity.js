#!/usr/bin/env node

const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const sourceIndex = process.argv.indexOf("--source");
const sourcePath = sourceIndex >= 0 ? process.argv[sourceIndex + 1] : "main.js";
if (!sourcePath) {
	console.error("Missing path after --source");
	process.exit(2);
}
const source = fs.readFileSync(sourcePath, "utf8");

function maskCommentsAndStrings(input) {
	const output = input.split("");
	let state = "code", lastCodeChar = "", lastCodeWord = "", regexClass = false;
	for (let index = 0; index < input.length; index += 1) {
		const char = input[index];
		const next = input[index + 1];
		if (state === "line-comment") {
			if (char === "\n") state = "code"; else output[index] = " ";
			continue;
		}
		if (state === "block-comment") {
			if (char === "*" && next === "/") { output[index] = output[index + 1] = " "; index += 1; state = "code"; } else if (char !== "\n") output[index] = " ";
			continue;
		}
		if (state === "single" || state === "double" || state === "template") {
			if (char === "\\") {
				output[index] = " ";
				if (index + 1 < input.length && input[index + 1] !== "\n") output[index + 1] = " ";
				index += 1;
			} else if ((state === "single" && char === "'") || (state === "double" && char === '"') || (state === "template" && char === "`")) { output[index] = " "; state = "code"; } else if (char !== "\n") output[index] = " ";
			continue;
		}
		if (state === "regex") {
			if (char === "\\") {
				output[index] = " ";
				if (index + 1 < input.length && input[index + 1] !== "\n") output[index + 1] = " ";
				index += 1;
			} else if (char === "[" && !regexClass) { regexClass = true; output[index] = " "; } else if (char === "]" && regexClass) { regexClass = false; output[index] = " "; }
			else if (char === "/" && !regexClass) {
				output[index] = " "; state = "code"; lastCodeChar = "/"; lastCodeWord = "";
				while (/[A-Za-z]/.test(input[index + 1] || "")) output[++index] = " ";
			} else if (char !== "\n") output[index] = " ";
			continue;
		}
		if (char === "/" && next === "/") {
			output[index] = output[index + 1] = " "; index += 1; state = "line-comment";
		} else if (char === "/" && next === "*") {
			output[index] = output[index + 1] = " "; index += 1; state = "block-comment";
		} else if (char === "'" || char === '"' || char === "`") {
			output[index] = " "; state = char === "'" ? "single" : char === '"' ? "double" : "template";
		} else if (char === "/" && (lastCodeWord === "return" || input.slice(0, index).trimEnd().endsWith("=>") || !lastCodeChar || "(,=:[!&|?{};".includes(lastCodeChar))) {
			output[index] = " "; state = "regex"; regexClass = false;
		} else if (!/\s/.test(char)) {
			lastCodeChar = char;
			if (/[A-Za-z0-9_$]/.test(char)) {
				const word = /^[A-Za-z0-9_$]+/.exec(input.slice(index));
				lastCodeWord = word[0];
			} else lastCodeWord = "";
		}
	}
	return output.join("");
}

const code = maskCommentsAndStrings(source);
const known = new Set([
	"require", "JSON", "Object", "Array", "Promise", "String", "Number", "Boolean", "Math", "Date", "Error", "console", "process", "Buffer", "Set", "Map", "WeakMap", "WeakSet", "RegExp", "Symbol", "BigInt", "Intl", "Reflect", "Proxy", "clearImmediate", "setImmediate", "queueMicrotask", "setTimeout", "setInterval", "clearTimeout", "clearInterval", "parseInt", "parseFloat", "isNaN", "fetch", "AbortSignal", "URL", "URLSearchParams", "TextEncoder", "TextDecoder", "structuredClone", "encodeURIComponent", "decodeURIComponent",
	"if", "for", "while", "switch", "catch", "return", "typeof", "function", "async", "await", "new", "do", "else", "with", "of", "in", "delete", "void", "yield", "instanceof",
]);

for (let index = 0; index < code.length; index += 1) {
	const rest = code.slice(index);
	const functionMatch = /^\s*function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(rest);
	if (functionMatch) known.add(functionMatch[1]);
	const declarationMatch = /^\s*(?:const|let|var)\s+(\{[\s\S]*?\}|[A-Za-z_$][\w$]*)\s*=/.exec(rest);
	if (declarationMatch) {
		const names = declarationMatch[1].trim();
		if (names.startsWith("{")) {
			for (const part of names.slice(1, names.lastIndexOf("}")).split(",")) {
				const binding = /^\s*([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(part);
				if (binding) known.add(binding[1]);
			}
		} else {
			const binding = /^([A-Za-z_$][\w$]*)/.exec(names);
			if (binding) known.add(binding[1]);
		}
	}
}

const lineAt = (offset) => code.slice(0, offset).split("\n").length, unknown = [];
const callPattern = /(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g;
for (const match of code.matchAll(callPattern)) {
	if (!known.has(match[1])) unknown.push({ name: match[1], line: lineAt(match.index) });
}

for (const item of unknown) console.log(`UNDEFINED ${item.name} at line ${item.line}`);
process.exitCode = unknown.length > 0 ? 1 : 0;
console.log(`RESULT: undefined=${unknown.length}`);

if (process.argv.includes("--boot")) {
	const boot = spawnSync("timeout", ["25", "xvfb-run", "-a", "npx", "electron", ".", "--no-sandbox"], {
		encoding: "utf8",
		timeout: 30000,
	});
	const output = `${boot.stdout || ""}\n${boot.stderr || ""}`;
	process.stdout.write(output);
	if (boot.error || (boot.status !== 0 && boot.status !== 124) || /is not defined|Uncaught Exception/.test(output)) {
		console.error("BOOT: failed");
		process.exitCode = 1;
	} else {
		console.log("BOOT: ok");
	}
}
