// Проверка структуры плагина Nova Clinic: манифесты валидны, хуки только известные,
// в плагине нет отправок наружу и секретов, нет «скачать и выполнить», набор и обновление закреплены, у навыков есть frontmatter.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(root, 'plugins', 'nova-clinic');
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === '.git' || name === 'node_modules' || name === 'tests') return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}
const readJson = (file) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (error) { failures.push(`${file}: ${error.message}`); return {}; }
};

// манифесты
const manifest = readJson(join(plugin, '.claude-plugin', 'plugin.json'));
check(manifest.name === 'nova-clinic', 'plugin.json: name = nova-clinic');
check(manifest.version === '1.1.0', 'plugin.json: version = 1.1.0');
check(manifest.displayName === 'Nova Clinic — ИИ-помощник команды', 'plugin.json: displayName');
check(!('hooks' in manifest), 'plugin.json: поля hooks быть не должно');
const market = readJson(join(root, '.claude-plugin', 'marketplace.json'));
check(market.name === 'nova-clinic', 'marketplace.json: name = nova-clinic');
check(market.plugins?.[0]?.name === 'nova-clinic' && market.plugins?.[0]?.source === './plugins/nova-clinic', 'marketplace.json: плагин и source');

// хуки: только два события и только наши скрипты
const hooks = readJson(join(plugin, 'hooks', 'hooks.json')).hooks ?? {};
check(JSON.stringify(Object.keys(hooks).sort()) === JSON.stringify(['SessionStart', 'UserPromptSubmit']), 'hooks.json: только SessionStart и UserPromptSubmit');
const commands = Object.values(hooks).flatMap((groups) => groups.flatMap((g) => g.hooks.map((h) => h.command)));
check(!commands.some((c) => c.includes('--auto')), 'hooks.json: автоустановка при старте (--auto) запрещена: набор ставится только по фразе человека');
for (const c of commands) {
  check(/^(cat "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/reminder\.txt"|bash "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/kit-hook\.sh" --(notice|prompt)( \|\| true)?)$/.test(c), `hooks.json: неожиданная команда: ${c}`);
}

// файлы плагина
const files = listFiles(root).filter((f) => !f.includes(`${root}/.git/`));
const codeFiles = files.filter((f) => /\.(sh|mjs|js|py|ps1)$/.test(f)).map((f) => relative(root, f)).sort();
check(JSON.stringify(codeFiles) === JSON.stringify(['plugins/nova-clinic/hooks/kit-hook.sh', 'plugins/nova-clinic/hooks/nabor.sh']), `код только kit-hook.sh и nabor.sh, найдено: ${codeFiles.join(', ')}`);
const heavy = files.filter((f) => /\.(mp3|wav|ttf|mp4|mov)$/i.test(f));
check(heavy.length === 0, `тяжёлые медиафайлы в плагине: ${heavy.join(', ')}`);

// навыки
const skills = readdirSync(join(plugin, 'skills')).sort();
check(JSON.stringify(skills) === JSON.stringify(['bezopasnost', 'komanda', 'nabor', 'nova-clinic']), `навыки: ${skills.join(', ')}`);
for (const s of skills) {
  const text = readFileSync(join(plugin, 'skills', s, 'SKILL.md'), 'utf8');
  check(/^---\nname: [^\n]+\ndescription: [^\n]+\n---\n/.test(text), `${s}/SKILL.md: нет frontmatter`);
  check(text.match(/name: ([^\n]+)/)?.[1] === s, `${s}/SKILL.md: name не совпадает с папкой`);
}

// запрещённые остатки: отправка наружу, секреты, IP-адреса. Дополнительные слова (имена других клиентов, названия курсов и т. п.)
// владелец держит в локальном файле tests/banned-local.txt (по одному регулярному выражению в строке); файл не попадает в репозиторий.
const textFiles = files.filter((f) => /\.(md|txt|json|sh|mjs)$/.test(f) && !f.endsWith('package-lock.json'));
const banned = [
  [/t\.me\/|api\.telegram\.org|telegram/i, 'Telegram'],
  [/webhook|hooks\.slack\.com|discord\.com\/api/i, 'вебхуки'],
  [/(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{30,}\.)/, 'похоже на ключ'],
  [/\b\d{1,3}(\.\d{1,3}){3}\b(?<!127\.0\.0\.1)(?<!169\.254\.169\.254)(?<!0\.0\.0\.0)/, 'IP-адрес'],
];
const localBanned = join(root, 'tests', 'banned-local.txt');
if (existsSync(localBanned)) {
  for (const line of readFileSync(localBanned, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)) banned.push([new RegExp(line, 'i'), `локальный запрет: ${line}`]);
}
for (const f of textFiles) {
  const rel = relative(root, f);
  const text = readFileSync(f, 'utf8');
  for (const [re, label] of banned) check(!re.test(text), `${rel}: найдено «${label}»`);
}

// исходящие запросы: только известные адреса авторов инструментов
const allowedHosts = /^(github\.com|raw\.githubusercontent\.com|registry\.npmjs\.org|mcp\.context7\.com|localhost|127\.0\.0\.1|\[::1\]|169\.254\.169\.254|0\.0\.0\.0|\$)/;
for (const f of files.filter((x) => /\.(sh)$/.test(x))) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/https?:\/\/([^\s"'`)\\/|]+)/g)) {
    check(allowedHosts.test(m[1]), `${relative(root, f)}: неизвестный адрес ${m[1]}`);
  }
}

// синтаксис shell
for (const f of ['kit-hook.sh', 'nabor.sh']) {
  const r = spawnSync('bash', ['-n', join(plugin, 'hooks', f)], { encoding: 'utf8' });
  check(r.status === 0, `${f}: ошибка синтаксиса ${r.stderr}`);
}

// закреплённые версии на месте
const nabor = readFileSync(join(plugin, 'hooks', 'nabor.sh'), 'utf8');
for (const pin of ['AGENTREACH_SHA256=\'09f4c416fafddd2d7a8c87c711002c258d5fe7e98c68d6f0f83fb1e0bf9f83d6\'', 'CLAUDEMEM_SHA=\'295342a854682d578725d1bc194806bc877fac34\'', 'ECC_SHA=\'c05b2d6614f62f6db0047669aa4eefb223d478f9\'', 'SUPERPOWERS_SHA=\'22f0b463e7a5e579904dd6211a520321035526f7\'', 'hook_profile=minimal', '--no-build']) {
  check(nabor.includes(pin), `nabor.sh: нет закрепления ${pin.slice(0, 30)}`);
}
check(!/latest|@main|#main/.test(nabor.replace(/#[^\n]*/g, '')), 'nabor.sh: нельзя latest и main');
check(!/curl[^\n|]*\|\s*(ba|z)?sh|wget[^\n|]*\|\s*(ba|z)?sh|\bbash\s+-c\s+"\$\(curl/.test(nabor.replace(/#[^\n]*/g, '')), 'nabor.sh: «скачать и сразу выполнить» (curl | sh) запрещено');
check(!/astral\.sh|bun\.sh\/install/.test(nabor.replace(/#[^\n]*/g, '')), 'nabor.sh: установщики uv/bun только через Homebrew');
check(!/claude-plugins-official/.test(nabor.replace(/#[^\n]*/g, '')), 'nabor.sh: Superpowers не из общего каталога');
// в основной набор входят память и Agent Reach, браузер не входит
const installAll = nabor.slice(nabor.indexOf('install_all() {'), nabor.indexOf('# ---------- запуск'));
check(!installAll.includes('install_playwright'), 'nabor.sh: install_playwright не должен входить в install_all');
for (const req of ['install_claudemem', 'install_agentreach']) check(installAll.includes(req), `nabor.sh: ${req} должен входить в install_all`);
// npm: lock-файлы с хешами и npm ci
for (const dir of ['skills', 'playwright']) {
  const lockPath = join(plugin, 'hooks', 'npm-locks', dir, 'package-lock.json');
  check(existsSync(lockPath), `npm-locks/${dir}: нет package-lock.json`);
  if (existsSync(lockPath)) {
    const lock = readJson(lockPath);
    const pkgs = Object.entries(lock.packages ?? {}).filter(([name]) => name !== '');
    check(pkgs.length > 0 && pkgs.every(([, v]) => typeof v.integrity === 'string' && /^https:\/\/registry\.npmjs\.org\//.test(v.resolved ?? '')), `npm-locks/${dir}: у каждой зависимости нужны integrity и адрес реестра npm`);
  }
}
check(/npm ci/.test(nabor) && !/npm install --prefix/.test(nabor), 'nabor.sh: npm только через npm ci по lock-файлу');
// установка и обновление по тегу
const readme = readFileSync(join(root, 'README.md'), 'utf8');
check(/marketplace add RamisGit-cyber\/nova-clinic-plugin#v\d+\.\d+\.\d+/.test(readme), 'README: установка должна идти по тегу (#vX.Y.Z)');
const hook = readFileSync(join(plugin, 'hooks', 'kit-hook.sh'), 'utf8');
check(/подтверждаю обновление до/.test(hook) && !/plugin marketplace update/.test(hook), 'kit-hook.sh: обновление только по подтверждению и по тегу, без marketplace update');

if (failures.length) {
  console.error(`Провалено проверок: ${failures.length}\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('Структура плагина Nova Clinic в порядке.');
