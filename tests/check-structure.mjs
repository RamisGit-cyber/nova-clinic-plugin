// Проверка структуры плагина Nova Clinic: манифесты валидны, хуки только известные,
// в плагине нет курсовых остатков, отправок наружу и секретов, у навыков есть frontmatter.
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
check(manifest.version === '1.0.0', 'plugin.json: version = 1.0.0');
check(manifest.displayName === 'Nova Clinic — ИИ-помощник команды', 'plugin.json: displayName');
check(!('hooks' in manifest), 'plugin.json: поля hooks быть не должно');
const market = readJson(join(root, '.claude-plugin', 'marketplace.json'));
check(market.name === 'nova-clinic', 'marketplace.json: name = nova-clinic');
check(market.plugins?.[0]?.name === 'nova-clinic' && market.plugins?.[0]?.source === './plugins/nova-clinic', 'marketplace.json: плагин и source');

// хуки: только два события и только наши скрипты
const hooks = readJson(join(plugin, 'hooks', 'hooks.json')).hooks ?? {};
check(JSON.stringify(Object.keys(hooks).sort()) === JSON.stringify(['SessionStart', 'UserPromptSubmit']), 'hooks.json: только SessionStart и UserPromptSubmit');
const commands = Object.values(hooks).flatMap((groups) => groups.flatMap((g) => g.hooks.map((h) => h.command)));
for (const c of commands) {
  check(/^(cat "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/reminder\.txt"|bash "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/kit-hook\.sh" --(notice|auto|prompt)( \|\| true)?)$/.test(c), `hooks.json: неожиданная команда: ${c}`);
}

// файлы плагина
const files = listFiles(root).filter((f) => !f.includes(`${root}/.git/`));
const codeFiles = files.filter((f) => /\.(sh|mjs|js|py|ps1)$/.test(f)).map((f) => relative(root, f)).sort();
check(JSON.stringify(codeFiles) === JSON.stringify(['plugins/nova-clinic/hooks/kit-hook.sh', 'plugins/nova-clinic/hooks/nabor.sh']), `код только kit-hook.sh и nabor.sh, найдено: ${codeFiles.join(', ')}`);
for (const f of ['svodka-send.mjs']) check(!existsSync(join(plugin, 'hooks', f)), `${f} не должен существовать`);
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

// запрещённые остатки: курс, поток, ссылки на группы, сводки, чужие клиенты, секреты
const textFiles = files.filter((f) => /\.(md|txt|json|sh|mjs)$/.test(f));
const banned = [
  [/ИИнут/i, 'название курса'], [/поток\s*\d|7 поток|потока/i, 'поток'], [/домашк/i, 'домашка'], [/урок(а|у|е|ов)?\s*\d/i, 'номер урока'],
  [/svodka|сводк[аиу] (рамису|для рамиса)|📨/i, 'сводки'], [/t\.me\/|api\.telegram\.org|telegram/i, 'Telegram'],
  [/webhook|hooks\.slack\.com|discord\.com\/api/i, 'вебхуки'], [/Fusion|Тойбосс|Адал Азык/i, 'другие клиенты'],
  [/(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{30,}\.)/, 'похоже на ключ'],
  [/\b\d{1,3}(\.\d{1,3}){3}\b(?<!127\.0\.0\.1)/, 'IP-адрес'],
];
for (const f of textFiles) {
  const rel = relative(root, f);
  if (rel === 'NOTICE.md' || rel === 'CHANGELOG.md' || rel === 'README.md') continue; // там честная ссылка на основу плагина
  const text = readFileSync(f, 'utf8');
  for (const [re, label] of banned) check(!re.test(text), `${rel}: найдено «${label}»`);
}

// исходящие запросы: только известные адреса авторов инструментов
const allowedHosts = /^(github\.com|raw\.githubusercontent\.com|registry\.npmjs\.org|mcp\.context7\.com|astral\.sh|bun\.sh|pypi\.org|docs\.strix\.ai|docs\.graphify\.com|graphify\.com|git-scm\.com|nodejs\.org|context7\.com|api\.github\.com|vercel\.com|supabase\.com|nova\.kg|mysite\.kg|localhost)/;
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
for (const pin of ['AGENTREACH_SHA256=\'f68440550018764d935317437e404c091fa54db789d5b87c0ea80968393edd92\'', 'CLAUDEMEM_SHA=\'295342a854682d578725d1bc194806bc877fac34\'', 'ECC_SHA=\'c05b2d6614f62f6db0047669aa4eefb223d478f9\'', 'hook_profile=minimal']) {
  check(nabor.includes(pin), `nabor.sh: нет закрепления ${pin.slice(0, 30)}`);
}
check(!/latest|@main|#main/.test(nabor.replace(/#[^\n]*/g, '')), 'nabor.sh: нельзя latest и main');

if (failures.length) {
  console.error(`Провалено проверок: ${failures.length}\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('Структура плагина Nova Clinic в порядке.');
