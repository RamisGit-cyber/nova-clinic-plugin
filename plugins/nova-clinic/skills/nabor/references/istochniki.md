# Набор Nova Clinic: источники, лицензии, способ установки

Проверено 15.12.2026: каждый источник открыт, лицензия прочитана, закреплённые коммиты и теги существуют, автор официальный. Чужой код в этот репозиторий не скопирован: скрипт `hooks/nabor.sh` ставит всё из первоисточника. Коммиты и версии закреплены, на `latest` и `main` не заменять. Новый коммит или версию принимает владелец плагина после проверки: меняется один блок констант вверху скрипта.

| Что | Источник | Лицензия | Как ставится | Ключ или аккаунт |
|---|---|---|---|---|
| find-skills | github.com/vercel-labs/skills, папка `skills/find-skills`, коммит 71e158f | MIT | клон на закреплённом коммите + установщик `skills@1.10.1` (один раз в `~/.nova-clinic/tools`, без скриптов установки): `add <папка> --skill find-skills -g -a claude-code -y --copy`. Нужен Node.js 22.20+ | нет |
| humanizer | github.com/blader/humanizer, тег v4.0.0, коммит b48c832 | MIT | то же, через закреплённый клон | нет |
| impeccable | github.com/pbakaus/impeccable (Paul Bakaus), v4.8.0, коммит 9fadc41 | Apache-2.0 | то же; только навык, без хуков | нет |
| emil-design-eng, apple-design, animate, animation-vocabulary, find-animation-opportunities, improve-animations | github.com/emilkowalski/skills (Emil Kowalski), коммит f1090be | MIT | то же | нет |
| security-audit | github.com/cloudflare/security-audit-skill, коммит c1c8a8c | MIT | то же. Запускается только по просьбе; полный аудит расходует много лимита | нет |
| Superpowers | github.com/obra/superpowers (Jesse Vincent), официальный маркетплейс Anthropic `claude-plugins-official` | MIT | `claude plugin marketplace add anthropics/claude-plugins-official`, `claude plugin install superpowers@claude-plugins-official`. Версию закрепляет маркетплейс Anthropic. У плагина есть хук SessionStart | нет |
| ECC (Everything Claude Code) | github.com/affaan-m/ECC, тег v2.2.3 (аннотированный), коммит c05b2d6 | MIT | `claude plugin marketplace add affaan-m/ECC#v2.2.3`, сверка коммита, `claude plugin install ecc@ecc --config hook_profile=minimal` | нет |
| claude-mem (память) | github.com/thedotmack/claude-mem, тег v17.3.2, коммит 295342a | Apache-2.0 | `claude plugin marketplace add thedotmack/claude-mem#v17.3.2`, сверка коммита, `claude plugin install claude-mem@thedotmack`. До установки в `~/.claude-mem` пишутся настройки: автообновление выключено, телеметрия выключена. Нужен Bun. Первый запуск сессии докачивает около 600 МБ | нет |
| Playwright MCP | github.com/microsoft/playwright-mcp, npm `@playwright/mcp@0.0.86` | Apache-2.0 | `npm install --prefix ~/.nova-clinic/mcp --ignore-scripts @playwright/mcp@0.0.86`, затем `claude mcp add --scope user playwright -- <путь> --isolated` (отдельный временный профиль браузера без ваших входов) | нет |
| Context7 | github.com/upstash/context7; удалённый MCP по HTTP | MIT | `claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp`. Кода на компьютере нет; вопросы про библиотеки уходят в сервис Context7 | не нужен |
| Agent Reach | github.com/Panniantong/Agent-Reach, релиз v1.6.2, zip с SHA-256 `f6844055…edd92` (совпадает с суммой, которую публикует GitHub) | MIT | по их `docs/install.md`: `uv tool install <zip релиза>`; затем хук только регистрирует навык (`agent-reach skill link`). Шаг `agent-reach setup` хук **не** запускает. Мы берём тот же релиз, но закреплённый и со сверкой суммы вместо `releases/latest`. **Не** пакет `agent-reach` с PyPI: это другой проект. `setup` докачивает инструменты каналов (GitHub, YouTube, сайты) с версиями, которые задаёт сам Agent Reach, поэтому Claude запускает его только по просьбе человека и показывает отчёт установки | нет для каналов по умолчанию |
| graphify | github.com/Graphify-Labs/graphify (раньше safishamsi/graphify), PyPI `graphifyy` (две «y») 0.9.127 | Apache-2.0 | `uv tool install --no-build --exclude-newer 2026-12-15 graphifyy==0.9.127 --python 3.13` (только готовые сборки), затем `graphify install` | нет |

## Что осознанно не ставим

- Монтаж видео (HyperFrames, Remotion, ffmpeg-skill, музыка и шрифты): тяжёлый и клинике не нужен. Добавим, если понадобится.
- Игровые навыки, Teardown, Anatomy, Earshot: не по задаче.
- 21st Magic MCP и Refero: нужен личный ключ или платный тариф.
- Strix (ИИ-пентест): знание есть в навыке `bezopasnost`, но сам не ставится.
- Всё, что отправляет отчёты о занятиях или данные людей наружу: этого в плагине нет и не будет.

## Остаточный риск (честно)

- Транзитивные зависимости PyPI и npm пакетов верхнего уровня не закреплены хешами: ограничены датой (`--exclude-newer`), для graphify только готовые сборки, у npm-пакетов отключены скрипты установки.
- Superpowers берётся из официального маркетплейса Anthropic, версию задаёт он. У плагина хук SessionStart, он работает в каждой сессии.
- ECC: у плагина много хуков, но в режиме `minimal` по их `hooks.json` работает малая часть (в основном при завершении сессии), остальные помечены `standard,strict`. В скриптах хуков ECC (версия 2.2.3) поиском не найдено исходящих сетевых запросов, кроме обращения к локальному 127.0.0.1; это проверка поиском, а не полный аудит. Настройка `hook_profile=minimal` после установки подтверждена в настройках. Выключается фразой «выключи ECC».
- claude-mem: поставщик сводок по умолчанию `claude` (работает через вашу подписку Claude, сторонним моделям данные не уходят; проверено по настройкам по умолчанию версии 17.3.2). Заметки о сессиях лежат в `~/.claude-mem` без шифрования, поэтому настоящие данные пациентов в чат вставлять нельзя. Постоянно работающий процесс (слушает только 127.0.0.1) с хуками на каждый запрос; ставит npm-зависимости по своему lock-файлу без `--ignore-scripts` (так устроен сам плагин). Хранит заметки о сессиях локально.
- Agent Reach `setup` (только по просьбе человека) ставит инструменты каналов с версиями, которые задаёт сам Agent Reach.
- Подробный журнал всех шагов установки: `~/.nova-clinic/install-steps.log`.
- Установщики Bun и uv без Homebrew скачиваются с официальных сайтов (bun.sh, astral.sh) без контрольной суммы (авторы её не публикуют) и без Homebrew только по фразе человека; установщик Bun может дописать PATH в `~/.zshrc` или `~/.bashrc`. На Mac с Homebrew uv и bun хук ставит сам (`brew install uv`, `brew install oven-sh/bun/bun`: формула uv из homebrew-core и официальный tap самого Bun).
- Superpowers берётся из официального маркетплейса Anthropic без закрепления коммита (маркетплейс Anthropic сам задаёт версию).
- npm-пакеты ограничены датой проверки (`--before`), зависимости Agent Reach (uv) ограничены `--exclude-newer`, но не хешами; `--no-build` для Agent Reach включить нельзя: релиз поставляется исходниками.

## Windows (не проверялось)

Хуки плагина работают на Mac и Linux. На Windows у команд Claude нет песочницы, поэтому Claude может поставить набор сам, по этой таблице: плагины командами `claude plugin marketplace add …` / `claude plugin install …` (строки в столбце «Как ставится»), навыки через `npx skills@1.10.1 add <клон на закреплённом коммите> --skill <имя> -g -a claude-code -y --copy`, Agent Reach и graphify через `uv tool install` (uv: `winget install --id astral-sh.uv -e`), память claude-mem после `winget install --id Oven-sh.Bun -e`. Скажи человеку честно, что на Windows это ручной путь и он не проверялся.
