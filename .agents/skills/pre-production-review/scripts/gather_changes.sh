#!/usr/bin/env bash
# Resume los cambios locales respecto a una rama base y busca señales de alerta.
# Uso: bash gather_changes.sh [rama-base] [ruta1 ruta2 ...]
#   rama-base: por defecto main (prueba origin/main, master si no existe)
#   rutas    : opcional, limita el análisis a esas carpetas/archivos
# Solo LEE el repositorio; no modifica nada.

set -u
BASE="${1:-main}"
shift 2>/dev/null || true
SPEC=("$@")

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "ERROR: no estás dentro de un repositorio git. Ejecuta el script desde la raíz del proyecto."
  exit 1
fi

# Resolver rama base
if ! git rev-parse --verify "$BASE" >/dev/null 2>&1; then
  for c in origin/main master origin/master; do
    if git rev-parse --verify "$c" >/dev/null 2>&1; then BASE="$c"; break; fi
  done
fi
if ! git rev-parse --verify "$BASE" >/dev/null 2>&1; then
  echo "ERROR: no encontré la rama base '$BASE'. Pásala como argumento: bash gather_changes.sh <rama>"
  exit 1
fi

CURRENT=$(git rev-parse --abbrev-ref HEAD)
# Los argumentos de ruta se pasan siempre tras "--"
gd() { git diff "$@" -- ${SPEC[@]+"${SPEC[@]}"}; }
echo "=============================================="
echo " RESUMEN DE CAMBIOS"
echo "=============================================="
echo "Rama actual : $CURRENT"
echo "Rama base   : $BASE"
[ ${#SPEC[@]} -gt 0 ] && echo "Alcance     : ${SPEC[*]}"
echo

echo "--- Estado sin commitear ---"
git status --short -- ${SPEC[@]+"${SPEC[@]}"}
echo

echo "--- Commits que se subirían ---"
git log --oneline "$BASE"..HEAD -- ${SPEC[@]+"${SPEC[@]}"} 2>/dev/null | head -50
echo

# Todos los archivos cambiados (commits + working tree + staged + nuevos sin trackear)
FILES=$( { gd --name-only "$BASE"...HEAD 2>/dev/null; gd --name-only; gd --name-only --cached; git ls-files --others --exclude-standard -- ${SPEC[@]+"${SPEC[@]}"}; } | sort -u | sed '/^$/d')

if [ -z "$FILES" ]; then
  echo "No hay cambios respecto a $BASE."
  exit 0
fi

echo "--- Tamaño del diff ---"
gd --shortstat "$BASE" 2>/dev/null
echo

classify() { echo "$FILES" | grep -E "$1" || true; }

echo "=============================================="
echo " ARCHIVOS CLASIFICADOS"
echo "=============================================="
echo "## Migraciones / base de datos (REVISAR CON MÁXIMA ATENCIÓN)"
classify '(^|/)database/(migrations|seeders|factories)/|\.sql$'
echo
echo "## Rutas"
classify '(^|/)routes/'
echo
echo "## Backend (PHP/Laravel)"
classify '\.php$' | grep -vE '(^|/)(database|routes|config|tests)/' || true
echo
echo "## Configuración / entorno"
classify '(^|/)config/|\.env|docker|nginx|apache|\.htaccess|Dockerfile|\.github/|\.gitlab-ci|vite\.config|webpack|next\.config'
echo
echo "## Frontend (JS/TS/JSX/TSX/Vue/CSS)"
classify '\.(jsx?|tsx?|vue|css|scss|html)$' | grep -vE '(^|/)(vendor|node_modules)/' || true
echo
echo "## Dependencias (composer/npm)"
classify '(composer\.(json|lock)|package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml)'
echo
echo "## Pruebas"
classify '(^|/)tests?/|\.(test|spec)\.(jsx?|tsx?)$'
echo

echo "=============================================="
echo " SEÑALES DE ALERTA EN LAS LÍNEAS AÑADIDAS"
echo "=============================================="
# Solo líneas añadidas (+) del diff completo contra la base, incluyendo cambios sin commitear
ADDED=$(gd "$BASE" -U0 2>/dev/null | grep -E '^\+|^\+\+\+ ' | grep -vE '^\+\+\+ /dev/null' || true)

scan() { # titulo, regex
  local out
  out=$(echo "$ADDED" | grep -nE "$2" | head -15 || true)
  if [ -n "$out" ]; then
    echo "⚠️  $1"
    echo "$out" | sed 's/^/     /'
    echo
  fi
}

scan "Depuración PHP (dd/dump/var_dump/print_r/ray)"      '^\+.*\b(dd|dump|var_dump|print_r|ray)\s*\('
scan "Depuración JS (console.log/debugger/alert)"         '^\+.*(console\.(log|debug|dir|table)|\bdebugger\b|\balert\()'
scan "localhost / IPs locales en el código"                '^\+.*(localhost|127\.0\.0\.1|192\.168\.[0-9]+\.[0-9]+|10\.0\.[0-9]+\.[0-9]+)'
scan "Posibles secretos (password/secret/token/api_key/private key)" '^\+.*(password|passwd|secret|api[_-]?key|token|private[_ -]?key|BEGIN (RSA|OPENSSH|PRIVATE))\s*[=:]\s*[\"'\''][^\"'\'']{6,}'
scan "SQL crudo (revisar bindings)"                        '^\+.*(DB::raw|whereRaw|selectRaw|orderByRaw|havingRaw|DB::(select|statement|unprepared))'
scan "Mass assignment riesgoso"                            '^\+.*(\$guarded\s*=\s*\[\s*\]|->(create|update|fill)\(\s*\$request->all\(\))'
scan "HTML sin sanear (XSS)"                               '^\+.*(dangerouslySetInnerHTML|innerHTML\s*=|\{!!)'
scan "eval / exec / system / shell_exec"                   '^\+.*\b(eval|exec|shell_exec|system|passthru|proc_open)\s*\('
scan "Debug activado"                                      '^\+.*(APP_DEBUG\s*=\s*true|debug.*=>\s*true)'
scan "Rutas / endpoints posiblemente sin protección (revisar middleware)" '^\+.*Route::(get|post|put|patch|delete|any|resource|apiResource)'
scan "Operaciones destructivas en migraciones"             '^\+.*(dropColumn|dropIfExists|Schema::drop|->drop\(|truncate|->change\(\)|renameColumn)'
scan "TODO / FIXME / HACK / XXX"                           '^\+.*\b(TODO|FIXME|HACK|XXX)\b'
scan "Marcadores de conflicto de merge"                    '^\+(<<<<<<<|=======|>>>>>>>)'
scan "Datos de prueba (test@, asdf, lorem ipsum)"          '^\+.*(test@|asdf|lorem ipsum|foo@|example\.com)'
scan "CORS abierto"                                        "^\+.*(allowed_origins.*\\*|Access-Control-Allow-Origin.*\\*)"

echo "=============================================="
echo " ARCHIVOS RIESGOSOS VERSIONADOS"
echo "=============================================="
RISKY=$(git ls-files | grep -E '(^|/)\.env$|\.env\.(production|local)$|\.pem$|\.key$|id_rsa|\.sqlite$|\.sql$|\.log$|(^|/)node_modules/|\.DS_Store$' | head -20 || true)
if [ -n "$RISKY" ]; then
  echo "⚠️  Estos archivos están en el repositorio y probablemente no deberían:"
  echo "$RISKY" | sed 's/^/     /'
else
  echo "Ninguno detectado."
fi
echo

echo "=============================================="
echo " ARCHIVOS GRANDES (>1 MB) EN LOS CAMBIOS"
echo "=============================================="
echo "$FILES" | while read -r f; do
  [ -f "$f" ] && [ "$(wc -c < "$f")" -gt 1048576 ] && echo "  $f ($(du -h "$f" | cut -f1))"
done
echo
echo "Listo. Estas son solo señales automáticas: la revisión del diff completo sigue siendo necesaria."
