# Набор Nova Clinic: источники, лицензии, способ установки

Проверено 15.12.2026: каждый источник открыт, лицензия прочитана, закреплённые коммиты и теги существуют, автор официальный. Чужой код в этот репозиторий не скопирован: скрипт `hooks/nabor.sh` ставит всё из первоисточника. Коммиты и версии закреплены, на `latest` и `main` не заменять. Новый коммит или версию принимает владелец плагина после проверки: меняется один блок констант вверху скрипта.

| Что | Источник | Лицензия | Как ставится | Ключ или аккаунт |
|---|---|---|---|---|
| find-skills | github.com/vercel-labs/skills, папка `skills/find-skills`, коммит 71e158f | MIT | клон на закреплённом коммите + установщик `skills@1.10.1` (один раз в `~/.nova-clinic/tools`: `npm ci --ignore-scripts` по `hooks/npm-locks/skills/package-lock.json` с хешами): `add <папка> --skill find-skills -g -a claude-code -y --copy`. Нужен Node.js 22.20+ | нет |
| humanizer | github.com/blader/humanizer, тег v4.0.0, коммит b48c832 | MIT | то же, через закреплённый клон | нет |
| impeccable | github.com/pbakaus/impeccable (Paul Bakaus), v4.8.0, коммит 9fadc41 | Apache-2.0 | то же; только навык, без хуков | нет |
| emil-design-eng, apple-design, animate, animation-vocabulary, find-animation-opportunities, improve-animations | github.com/emilkowalski/skills (Emil Kowalski), коммит f1090be | MIT | то же | нет |
| security-audit | github.com/cloudflare/security-audit-skill, коммит c1c8a8c | MIT | то же. Запускается только по просьбе; полный аудит расходует много лимита | нет |
| Superpowers | github.com/obra/superpowers (Jesse Vincent), тег v7.0.2, коммит 22f0b46 (свой каталог автора `superpowers-dev`, не общий каталог) | MIT | `claude plugin marketplace add obra/superpowers#v7.0.2`, сверка коммита, `claude plugin install superpowers@superpowers-dev`. У плагина есть хук SessionStart | нет |
| ECC (Everything Claude Code) | github.com/affaan-m/ECC, тег v2.2.3 (аннотированный), коммит c05b2d6 | MIT | `claude plugin marketplace add affaan-m/ECC#v2.2.3`, сверка коммита, `claude plugin install ecc@ecc --config hook_profile=minimal` | нет |
| claude-mem (память), с 1.1.0 в наборе | github.com/thedotmack/claude-mem, тег v17.3.2, коммит 295342a | Apache-2.0 | «поставь набор» (или отдельно «поставь память»): `claude plugin marketplace add thedotmack/claude-mem#v17.3.2`, сверка коммита, `claude plugin install claude-mem@thedotmack`. До установки в `~/.claude-mem` пишутся настройки: автообновление выключено, телеметрия выключена. Нужен Bun. Первый запуск сессии докачивает около 600 МБ. Хранит содержимое сессий на компьютере: данные пациентов в чат не вставляем (правило наставника) | нет |
| Playwright MCP, **только по отдельной просьбе** | github.com/microsoft/playwright-mcp, npm `@playwright/mcp@0.0.86` | Apache-2.0 | «поставь браузер»: `npm ci --ignore-scripts` по закреплённому `hooks/npm-locks/playwright/package-lock.json` (хеши всех зависимостей), затем `claude mcp add --scope user playwright -- <путь> --isolated --blocked-origins …` (профиль только в памяти; `file://` по умолчанию закрыт; локальные адреса и адрес данных облака заблокированы) | нет |
| Context7 | github.com/upstash/context7; удалённый MCP по HTTP | MIT | `claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp`. Кода на компьютере нет; вопросы про библиотеки уходят в сервис Context7 | не нужен |
| Agent Reach, с 1.1.0 в наборе | github.com/Panniantong/Agent-Reach, релиз v1.6.2, готовая сборка `agent_reach-1.6.2-py3-none-any.whl`, SHA-256 `09f4c416…f9f83d6` (совпадает с суммой, которую публикует GitHub) | MIT | «поставь набор» (или отдельно «поставь agent reach»): `uv tool install --force --no-build --exclude-newer 2026-12-15 <wheel>` (только готовые сборки, без запуска сборочного кода); затем хук только регистрирует навык (`agent-reach skill link`). Шаг `agent-reach setup` хук **не** запускает. **Не** пакет `agent-reach` с PyPI: это другой проект. `setup` докачивает инструменты каналов с версиями, которые задаёт сам Agent Reach, поэтому Claude запускает его только по просьбе человека и показывает отчёт установки | нет для каналов по умолчанию |
| graphify | github.com/Graphify-Labs/graphify (раньше safishamsi/graphify), PyPI `graphifyy` (две «y») 0.9.127 | Apache-2.0 | `uv tool install --no-build --exclude-newer 2026-12-15 graphifyy==0.9.127 --python 3.13` (только готовые сборки), затем `graphify install` | нет |

## Что осознанно не ставим

- Монтаж видео (HyperFrames, Remotion, ffmpeg-skill, музыка и шрифты): тяжёлый и клинике не нужен. Добавим, если понадобится.
- Игровые навыки, Teardown, Anatomy, Earshot: не по задаче.
- 21st Magic MCP и Refero: нужен личный ключ или платный тариф.
- Playwright: не в наборе по умолчанию (браузер открывает внешние адреса). Ставится только по отдельной просьбе. claude-mem и Agent Reach с версии 1.1.0 входят в набор (решение владельца плагина 15.12.2026); память хранит содержимое сессий, поэтому правило «данные пациентов в чат не вставляем» действует всегда.
- Strix (ИИ-пентест): знание есть в навыке `bezopasnost`, но сам не ставится.
- Всё, что отправляет отчёты о занятиях или данные людей наружу: этого в плагине нет и не будет.

## Остаточный риск (честно)

- Зависимости PyPI у graphify и Agent Reach ограничены датой (`--exclude-newer`) и только готовыми сборками (`--no-build`), но не хешами. Зависимости npm закреплены хешами через `package-lock.json` и `npm ci`, скрипты установки отключены.
- Superpowers: закреплён на теге v7.0.2 и коммите; у плагина хук SessionStart, он работает в каждой сессии. Обновление версии делается только в плагине Nova Clinic после просмотра изменений.
- ECC: у плагина много хуков, но в режиме `minimal` по их `hooks.json` работает малая часть (в основном при завершении сессии), остальные помечены `standard,strict`. В скриптах хуков ECC (версия 2.2.3) поиском не найдено исходящих сетевых запросов, кроме обращения к локальному 127.0.0.1; это проверка поиском, а не полный аудит. Настройка `hook_profile=minimal` после установки подтверждена в настройках. Выключается фразой «выключи ECC».
- claude-mem: поставщик сводок по умолчанию `claude` (работает через вашу подписку Claude, сторонним моделям данные не уходят; проверено по настройкам по умолчанию версии 17.3.2). Заметки о сессиях лежат в `~/.claude-mem` без шифрования, поэтому настоящие данные пациентов в чат вставлять нельзя. Постоянно работающий процесс (слушает только 127.0.0.1) с хуками на каждый запрос; ставит npm-зависимости по своему lock-файлу без `--ignore-scripts` (так устроен сам плагин). Хранит заметки о сессиях локально.
- Agent Reach `setup` (только по просьбе человека) ставит инструменты каналов с версиями, которые задаёт сам Agent Reach.
- Подробный журнал всех шагов установки: `~/.nova-clinic/install-steps.log`.
- uv и bun ставятся только через Homebrew (формула uv из homebrew-core и официальный tap самого Bun). Скриптов «скачать и выполнить» (curl | bash) плагин не использует: без Homebrew человек ставит программу сам с официального сайта автора.

## Windows (не проверялось)

Хуки плагина работают на Mac и Linux. На Windows у команд Claude нет песочницы, поэтому Claude может поставить набор сам, по этой таблице: плагины командами `claude plugin marketplace add …` / `claude plugin install …` (строки в столбце «Как ставится»), навыки через `npx skills@1.10.1 add <клон на закреплённом коммите> --skill <имя> -g -a claude-code -y --copy`, Agent Reach и graphify через `uv tool install` (uv: `winget install --id astral-sh.uv -e`), память claude-mem после `winget install --id Oven-sh.Bun -e`. Скажи человеку честно, что на Windows это ручной путь и он не проверялся.
