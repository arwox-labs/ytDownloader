#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

function usage() {
	console.error('Usage: node scripts/bug-intake.js --title "<title>" --error "<verbatim error>" [--file <path:line>] [--slug <slug>]');
}

function parseArgs(args) {
	const options = {};
	for (let i = 0; i < args.length; i += 1) {
		const key = args[i];
		if (!['--title', '--error', '--file', '--slug'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--')) {
			return null;
		}
		options[key.slice(2)] = args[++i];
	}
	return options;
}

function transliterate(value) {
	const map = {
		а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
		к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
		х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ы: 'y', э: 'e', ю: 'yu', я: 'ya', ъ: '', ь: ''
	};
	return [...value.toLowerCase()].map((char) => map[char] ?? char).join('');
}

function makeSlug(title) {
	return transliterate(title)
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40)
		.replace(/-+$/g, '') || 'bug';
}

const options = parseArgs(process.argv.slice(2));
if (!options || !options.title || !options.error) {
	usage();
	process.exit(2);
}

const slug = options.slug || makeSlug(options.title);
if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
	console.error('Error: --slug must contain 1–40 lowercase letters, digits, or hyphens.');
	process.exit(2);
}

const root = path.resolve(__dirname, '..');
const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const atomsDir = path.join(root, '.agent-work', 'atoms');
fs.mkdirSync(atomsDir, { recursive: true });
const existing = fs.readdirSync(atomsDir).find((name) => /^\d{8}-[^-]+-[a-z0-9-]+\.md$/.test(name) && name.endsWith(`-${slug}.md`));
if (existing) {
	console.log(`exists: ${path.relative(root, path.join(atomsDir, existing)).split(path.sep).join('/')}`);
	process.exit(0);
}

const id = Date.now().toString(36);
const atomPath = path.join(atomsDir, `${date}-${id}-${slug}.md`);
const relativePath = path.relative(root, atomPath).split(path.sep).join('/');
const file = options.file ? `- ${options.file}` : '- Определить по воспроизведению';
const contents = `# Баг: ${options.title}\n\n` +
	`**Цель:** Исправить баг: ${options.title}\n` +
	`**Файлы:** ${file}\n` +
	`**Контракт:** Устранить ошибку без изменения несвязанного поведения.\n` +
	`**Проверки:** Воспроизвести ошибку; добавить и выполнить регрессионный тест.\n` +
	`**Запреты:** Не менять несвязанные файлы и поведение.\n` +
	`**Условие провала:** Ошибка воспроизводится после фикса или проверка не проходит.\n\n` +
	`**Дословная ошибка:**\n\n\`\`\`\n${options.error}\n\`\`\`\n`;
fs.writeFileSync(atomPath, contents, { flag: 'wx' });
console.log(`card: ${relativePath} | branch: fix/opencode/${slug}`);
