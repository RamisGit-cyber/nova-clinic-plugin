#!/usr/bin/env bash
# Nova Clinic: хуки плагина (Mac и Linux).
#
# Зачем скрипт, а не команды Claude: в Claude Desktop команды Claude идут в песочнице, и она запрещает писать в ~/.claude
# (там навыки и плагины) и в ~/.claude.json (подключённые инструменты). Хуки приложение выполняет вне песочницы.
#
# Режимы:
#   --notice   SessionStart, быстрый: если набор нужен, сообщает человеку и Claude. Ничего не ставит.
#   --auto     SessionStart, асинхронный: ставит набор в фоне (nabor.sh install-all) и по окончании сообщает Claude.
#   --prompt   UserPromptSubmit: короткие фразы целиком: «поставь набор», «не ставь набор», «поставь uv», «поставь bun»,
#              «обнови плагин», «выключи ECC», «включи ECC». Остальной текст не разбирается и никуда не уходит.
#
# Принципы: файлы и проекты никуда не отправляются (только скачивание у авторов инструментов), вопросов не задаём,
# «уже стоит» не трогаем, отказ (status=declined) уважаем, ключи не нужны.

case "$(uname -s 2>/dev/null)" in Darwin|Linux) ;; *) exit 0 ;; esac
umask 077

KIT_VERSION="1.0.0"
STATE_DIR="$HOME/.nova-clinic"
STATE="$STATE_DIR/nabor.json"
LOCK="$STATE_DIR/nabor.lock"
LOG="$STATE_DIR/nabor.log"
SELF="${BASH_SOURCE[0]}"
HERE="$(cd "$(dirname "$SELF")" 2>/dev/null && pwd)"
NABOR="$HERE/nabor.sh"

# свои папки в конец: файл с именем git или node в них не должен перехватывать системные программы
export PATH="$PATH:$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin"
export DISABLE_TELEMETRY=1 DO_NOT_TRACK=1 NPM_CONFIG_REGISTRY="https://registry.npmjs.org/" NPM_CONFIG_UPDATE_NOTIFIER=false GIT_TERMINAL_PROMPT=0

state_str() { sed -n "s/.*\"$1\": *\"\([^\"]*\)\".*/\1/p" "$STATE" 2>/dev/null | head -1; }
state_num() { sed -n "s/.*\"$1\": *\([0-9][0-9]*\).*/\1/p" "$STATE" 2>/dev/null | head -1; }

ver_ge() { # $1 >= $2 (формат x.y.z)
  local a b i x y
  IFS=. read -r -a a <<<"$1"; IFS=. read -r -a b <<<"$2"
  for i in 0 1 2; do
    x="${a[$i]:-0}"; y="${b[$i]:-0}"
    case "$x$y" in *[!0-9]*) return 1;; esac
    [ "$x" -gt "$y" ] && return 0
    [ "$x" -lt "$y" ] && return 1
  done
  return 0
}

# Отказ человека (declined) никогда не затираем, кроме прямой фразы «поставь набор».
write_state() { # status tries missing notes
  [ "$(state_str status)" = "declined" ] && [ -z "${FORCE_STATE:-}" ] && return 0
  mkdir -p "$STATE_DIR"
  local tmp="$STATE.$$.tmp"
  printf '{"kit":"%s","status":"%s","tries":%s,"missing":"%s","notes":"%s"}\n' \
    "$KIT_VERSION" "$1" "${2:-0}" "$3" "$4" >"$tmp" && mv "$tmp" "$STATE"
}

need_install() {
  [ -n "${NOVA_CLINIC_NO_KIT:-}" ] && return 1
  mkdir -p "$STATE_DIR" 2>/dev/null || return 1
  local status kit tries
  status="$(state_str status)"; kit="$(state_str kit)"; tries="$(state_num tries)"
  [ "$status" = "declined" ] && return 1
  if ver_ge "${kit:-0.0.0}" "$KIT_VERSION"; then
    [ "$status" = "ok" ] && return 1
    { [ "$status" = "partial" ] || [ "$status" = "installing" ]; } && [ "${tries:-0}" -ge 3 ] && return 1
  fi
  return 0
}

# Поля из файла состояния попадают в контекст Claude: оставляем только буквы, цифры, пробел, дефис и подчёркивание.
clean() { printf '%s' "$1" | LC_ALL=C tr -cd 'a-zA-Z0-9 _-' | head -c 160; }

emit() { # сообщение человеку, контекст для Claude (одна строка JSON; в текстах нет кавычек и обратных косых)
  printf '{"systemMessage":"%s","hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "$1" "${3:-SessionStart}" "$2"
}

notice_mode() {
  need_install || return 0
  emit "Nova Clinic через минуту начнёт ставить инструменты для работы с Claude (память, помощники для разработки, дизайн, проверка безопасности) в фоне, до 15 минут, вводить ничего не нужно. Часть из них (память, ECC, Superpowers) потом работает автоматически в каждой сессии. Ваши файлы и проекты никуда не отправляются: инструменты только скачиваются у их авторов. На Mac с Homebrew также ставятся маленькие программы-помощники uv и bun. Не хотите: напишите «не ставь набор»." "Nova Clinic: хук ставит набор инструментов $KIT_VERSION в фоне вне песочницы. Скажи человеку одной строкой простыми словами, что ставится, что часть инструментов потом работает автоматически в каждой сессии, и как отказаться (фраза «не ставь набор»; до начала установки есть около минуты). Саму установку Bash-командами не запускай: в песочнице она не пройдёт."
}

missing_list() { bash "$NABOR" check 2>/dev/null | sed -n 's/^нет|//p' | tr '\n' ' '; }

# Установка набора. Первая попытка и повтор после неудачи идут одним путём.
install_run() {
  local prev tries kit_prev
  prev="$(state_num tries)"; kit_prev="$(state_str kit)"; ver_ge "${kit_prev:-0.0.0}" "$KIT_VERSION" || prev=0
  tries=$(( ${prev:-0} + 1 ))
  write_state installing "$tries" "" ""
  # Программы-помощники: на Mac с Homebrew ставим сами (они маленькие, пароль администратора не нужен); иначе только по фразе человека
  if command -v brew >/dev/null 2>&1; then
    bash "$NABOR" deps uv 2>&1; bash "$NABOR" deps bun 2>&1
  fi
  local missing notes=""
  bash "$NABOR" install-all 2>&1
  missing="$(missing_list)"
  # установщик инструмента изменил ~/.claude/settings.json: честно сообщаем, а не пишем «всё хорошо»
  if grep -q "изменил ~/.claude/settings.json" "$LOG" 2>/dev/null; then notes="$notes settings-changed"; missing="$missing settings-changed"; fi
  command -v uv >/dev/null 2>&1 || notes="$notes uv"
  { command -v bun >/dev/null 2>&1 || [ -x "$HOME/.bun/bin/bun" ]; } || notes="$notes bun"
  command -v git >/dev/null 2>&1 || notes="$notes git"
  command -v node >/dev/null 2>&1 || notes="$notes node"
  missing="$(printf '%s' "$missing" | xargs)"; notes="$(printf '%s' "$notes" | xargs)"
  if [ -z "$missing" ]; then write_state ok "$tries" "" "$notes"; else write_state partial "$tries" "$missing" "$notes"; fi
}

auto_mode() {
  need_install || return 0
  # Время передумать: около минуты после старта сессии, отказ («не ставь набор») перечитываем каждые 5 секунд
  local waited=0
  while [ -z "${NOVA_CLINIC_NOWAIT:-}" ] && [ "$waited" -lt 45 ]; do
    sleep 5; waited=$((waited + 5))
    need_install || return 0
  done
  # другая установка идёт? замок свежее 30 минут
  if [ -d "$LOCK" ] && [ -z "$(find "$LOCK" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then return 0; fi
  rmdir "$LOCK" 2>/dev/null
  mkdir "$LOCK" 2>/dev/null || return 0
  trap 'rmdir "$LOCK" 2>/dev/null' EXIT
  : >"$LOG" 2>/dev/null
  install_run >>"$LOG" 2>&1
  local status missing notes
  status="$(state_str status)"; missing="$(clean "$(state_str missing)")"; notes="$(clean "$(state_str notes)")"
  case "$status" in
    ok)      emit "Инструменты Nova Clinic поставлены. Закройте Claude полностью и откройте заново, тогда всё подхватится." "Nova Clinic: установка набора $KIT_VERSION завершена, status ok. Заметки: ${notes:-нет}. Скажи человеку одной фразой полностью перезапустить приложение (Mac: Cmd+Q и открыть заново). Если в заметках есть uv, bun, git или node, объясни по разделу про недостающие программы навыка nabor." ;;
    partial) emit "Часть инструментов не поставилась: ${missing:-см. журнал}. Спросите Claude: проверь набор." "Nova Clinic: установка набора $KIT_VERSION не дошла до конца (status partial). Не поставилось: ${missing:-неизвестно}. Заметки: ${notes:-нет}. Разбери по навыку nabor, журнал ~/.nova-clinic/nabor.log. Сам ничего не переустанавливай больше одного раза." ;;
  esac
}

# ---------- фразы человека ----------
# Печатаем только подсказку для Claude. Совпадение только с короткой явной просьбой целиком: фраза внутри длинного текста не считается.
which_phrase() {
  local raw="$1"
  printf '%s' "$raw" | node -e '
let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{
const p=String(JSON.parse(d).prompt||"").toLowerCase().replace(/ё/g,"е").replace(/[«»\"]/g,"").replace(/[.!?]+$/,"").trim();
if(p.length>80){console.log("");return}
const t=p.replace(/^пожалуйста,?\s*/,"");
if(/^не ставь (набор|инструменты)$/.test(t))return console.log("decline");
if(/^(поставь|установи) (набор|инструменты|набор инструментов)$/.test(t))return console.log("install");
if(/^(поставь|установи) uv$/.test(t))return console.log("uv");
if(/^(поставь|установи) (bun|бан)$/.test(t))return console.log("bun");
if(/^(обнови|обновить) (мой |наш )?(плагин( nova clinic)?|nova clinic)$|^обновись$/.test(t))return console.log("update");
if(/^выключи (ecc|экк|эцц)$/.test(t))return console.log("ecc-off");
if(/^включи (ecc|экк|эцц)$/.test(t))return console.log("ecc-on");
console.log("");
}catch(e){console.log("")}})' 2>/dev/null
}

own_version() { sed -n 's/.*"version": *"\([0-9][0-9.]*\)".*/\1/p' "$HERE/../.claude-plugin/plugin.json" 2>/dev/null | head -1 | tr -cd '0-9.' | head -c 20; }

limited() { local sec="$1"; shift; if command -v timeout >/dev/null 2>&1; then timeout "$sec" "$@"; elif command -v gtimeout >/dev/null 2>&1; then gtimeout "$sec" "$@"; else "$@"; fi; }

plugin_version() { # claude id
  "$1" plugin list --json 2>/dev/null | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const p=JSON.parse(d).find(x=>x.id===process.argv[1]);console.log(p?String(p.version).replace(/[^0-9a-zA-Z.-]/g,"").slice(0,20):"нет")}catch(e){console.log("неизвестно")}})' "$2" 2>/dev/null
}

run_detached_install() { # установка набора в фоне, не держим сообщение человека
  nohup bash "$SELF" --auto >/dev/null 2>&1 </dev/null &
}

prompt_mode() {
  local raw what cl before after code=0 lock="$STATE_DIR/update.lock"
  raw="$(cat 2>/dev/null | head -c 20000)"
  command -v node >/dev/null 2>&1 || return 0
  what="$(which_phrase "$raw")"
  [ -n "$what" ] || return 0
  mkdir -p "$STATE_DIR" 2>/dev/null
  case "$what" in
    decline)
      FORCE_STATE=1 write_state declined 0 "" ""
      echo "Nova Clinic (хук): человек отказался от набора, отказ записан. Скажи одной строкой: «Хорошо, набор ставить не буду. Передумаете, напишите «поставь набор».»" ;;
    install)
      FORCE_STATE=1 write_state none 0 "" ""
      NOVA_CLINIC_NOWAIT=1 run_detached_install
      echo "Nova Clinic (хук): установка набора запущена в фоне, до 15 минут, вводить ничего не нужно. Скажи человеку одной строкой, что ставится и что проверить результат можно фразой «проверь набор»; по готовности попроси полностью перезапустить приложение." ;;
    uv|bun)
      local out; out="$(bash "$NABOR" deps "$what" 2>&1 | tail -n 3)"
      echo "Nova Clinic (хук): программа $what: $(clean "$out"). Скажи человеку простыми словами результат. Если поставилась, предложи фразу «поставь набор», чтобы докончить установку." ;;
    update)
      cl="$(bash "$NABOR" claude-path 2>/dev/null)"
      if [ -z "$cl" ]; then
        echo "Nova Clinic (хук): человек просит обновить плагин, но программа claude не найдена. Установлена версия $(own_version). Скажи одной строкой: «Полностью закройте приложение и откройте заново; если версия не изменится, напишите тренеру».  Команды и меню плагинов не упоминай."
        return 0
      fi
      if [ -d "$lock" ] && [ -z "$(find "$lock" -maxdepth 0 -mmin +10 2>/dev/null)" ]; then echo "Nova Clinic (хук): обновление уже идёт, скажи подождать минуту."; return 0; fi
      rmdir "$lock" 2>/dev/null; mkdir "$lock" 2>/dev/null || return 0
      before="$(plugin_version "$cl" nova-clinic@nova-clinic)"
      limited 60 "$cl" plugin marketplace update nova-clinic >/dev/null 2>&1 || code=$?
      limited 60 "$cl" plugin update nova-clinic@nova-clinic >/dev/null 2>&1 || code=$?
      after="$(plugin_version "$cl" nova-clinic@nova-clinic)"
      rmdir "$lock" 2>/dev/null
      echo "Nova Clinic (хук): обновление выполнено вне песочницы. Версия до: $before, после: $after; код команд: $code (0 без ошибок). Скажи одной строкой, что было и что стало, и попроси ПОЛНОСТЬЮ перезапустить приложение (Mac: Cmd+Q и открыть заново). Версия не изменилась и код 0 значит «уже последняя». Код не 0: честно скажи, что обновление не прошло, и предложи написать тренеру." ;;
    ecc-off|ecc-on)
      cl="$(bash "$NABOR" claude-path 2>/dev/null)"
      [ -n "$cl" ] || { echo "Nova Clinic (хук): программа claude не найдена, ECC не переключён. Скажи об этом честно."; return 0; }
      if [ "$what" = ecc-off ]; then limited 60 "$cl" plugin disable ecc@ecc >/dev/null 2>&1 || code=$?; else limited 60 "$cl" plugin enable ecc@ecc >/dev/null 2>&1 || code=$?; fi
      echo "Nova Clinic (хук): переключение ECC выполнено вне песочницы, код команды: $code. Код 0 значит получилось: скажи одной строкой «ECC выключен (включён)» и попроси полностью перезапустить приложение. Код не 0 значит не получилось (например, ECC не установлен): скажи об этом честно." ;;
  esac
}

case "${1:-}" in
  --notice) notice_mode; exit 0 ;;
  --auto)   auto_mode; exit 0 ;;
  --prompt) prompt_mode; exit 0 ;;
  *)        echo "использование: kit-hook.sh --notice | --auto | --prompt"; exit 0 ;;
esac
