#!/usr/bin/env bash
# comb-guard-allowlist.sh — print the Comb guard allowlist JSON for an MFE repo.
#
# Usage (from anywhere):
#   bash scripts/comb-guard-allowlist.sh <repo_root> [scan_root ...]   (default scan root: src)
#   bash scripts/comb-guard-allowlist.sh . src > src/__tests__/comb-guard.allowlist.json
#
# Needs only bash + grep -E (macOS BSD grep and GNU grep). No node/npm.
#
# KEEP IN SYNC with src/__tests__/comb-guard.spec.ts: every $'...' pattern below is
# character-for-character the same as the '...' string in the spec's RULES
# (portable ERE/JS subset, no backslashes except \' for the quote). Change both together.
# Canonical copies: SO360 V.2/scripts/comb-guard/.
set -euo pipefail
export LC_ALL=C

repo="${1:-.}"; shift || true
roots=("$@"); [ ${#roots[@]} -eq 0 ] && roots=(src)
cd "$repo"

# Path exclusions (mirrors EXCLUDE_RE in the spec; grep output is "path:line:text").
EXCLUDE_RE='^([^:]*/)?(__tests__|__mocks__|__fixtures__|test|tests|node_modules)/|^[^:]*[.](test|spec|stories)[.]tsx?:|^[^:]*[.]d[.]ts:'
# Comment lines and reviewed exceptions (mirrors COMMENT_RE / EXCEPTION_MARK).
COMMENT_RE='^[^:]+:[0-9]+:[ 	]*(//|/[*]|[*]|[{]/[*])'
EXCEPTION_MARK='comb-exception'

# rule-id | include-glob(s) | pattern
RULES=(
  "raw-table|tsx|"$'<table( |>|$)'
  "raw-palette|ts,tsx|"$'(^|[^a-zA-Z0-9_-])(bg|text|border|border-[xytrbls]|ring|ring-offset|from|to|via|fill|stroke|divide|outline|placeholder|accent|caret|decoration)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}'
  "raw-palette|ts,tsx|"$'[[]#[0-9a-fA-F]{3,8}]'
  "raw-palette|ts,tsx|"$'style=[{][{].*: *[\'"]#[0-9a-fA-F]{3,8}[\'"]'
  "local-primitive|ts,tsx|"$'export (default )?(async )?(function|const|let|class) (Button|IconButton|Card|Modal|Dialog|Drawer|Badge|Tabs|Table|Select|Input|Spinner|Tooltip)([^a-zA-Z0-9_]|$)'
  "native-dialog|ts,tsx|"$'window[.](confirm|alert|prompt)[(]'
  "native-dialog|ts,tsx|"$'(^|[^.a-zA-Z0-9_$])(confirm|alert|prompt)[(][`\'"]'
  "view-action-column|ts,tsx|"$'label(: *|=[{]?)[\'"]View[\'"]'
  "view-action-column|ts,tsx|"$'>View<'
  "grid-12-cards|ts,tsx|"$'(^|[^a-zA-Z0-9_-])grid-cols-12([^0-9]|$)'
  "raw-control|tsx|"$'<(button|select|input|textarea)( |>|$)'
  "arbitrary-size|ts,tsx|"$'(^|[^a-zA-Z0-9_-])-?(text|w|min-w|max-w|h|min-h|max-h|size|p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y|leading|tracking|top|right|bottom|left|inset|inset-x|inset-y)-[[](-?[0-9.]|calc|min|max|clamp)'
)
# Per-rule "unless" (mirrors Rule.unless in the spec): a matching line is not a violation.
unless_for() {
  case "$1" in
    raw-control) printf '%s' $'type=[{]?[\'"](file|hidden)[\'"]' ;;
    *) printf '' ;;
  esac
}

pairs=""
for entry in "${RULES[@]}"; do
  id="${entry%%|*}"; rest="${entry#*|}"
  exts="${rest%%|*}"; pat="${rest#*|}"
  inc=()
  for e in ${exts//,/ }; do inc+=("--include=*.${e}"); done
  unless="$(unless_for "$id")"; [ -z "$unless" ] && unless='^$'   # '^$' never matches a grep -n line
  out="$(grep -rnE "${inc[@]}" -e "$pat" "${roots[@]}" 2>/dev/null \
    | grep -vE "$EXCLUDE_RE" | grep -vE "$COMMENT_RE" | grep -vF "$EXCEPTION_MARK" \
    | grep -vE "$unless" | grep -oE '^[^:]+' || true)"
  [ -n "$out" ] && pairs+="$(printf '%s\n' "$out" | sed "s/\$/	$id/")"$'\n'
done

# File-level rule page-trail (mirrors scanPageTrail in the spec): a <*PageTemplate / <RecordPage opening tag
# (read up to its closing '>') must contain 'trail='. Module-home files are skipped.
MODULE_HOME_FILES=(src/pages/DashboardPage.tsx)   # repo-relative paths, same list as MODULE_HOME_FILES in the spec
while IFS= read -r f; do
  skip=0; for h in ${MODULE_HOME_FILES[@]+"${MODULE_HOME_FILES[@]}"}; do [ "$f" = "$h" ] && skip=1; done
  [ $skip -eq 1 ] && continue
  if awk '
    { L[NR]=$0 }
    END {
      for (i=1;i<=NR;i++) {
        t=L[i]
        if (t ~ /^[ \t]*(\/\/|\/\*|\*|\{\/\*)/ || index(t,"comb-exception")>0) continue
        if (t !~ /<([A-Za-z]*PageTemplate|RecordPage)([^A-Za-z0-9_]|$)/) continue
        tag=""
        for (j=i;j<=NR && j<i+60;j++) { tag=tag L[j] "\n"; if (L[j] ~ /^[ \t]*\/?>/ || (j==i && L[j] ~ /\/?>[ \t]*$/)) break }
        if (tag !~ /(^|[^a-zA-Z0-9_])trail=/) { bad=1 }
      }
      exit bad?0:1
    }' "$f"; then pairs+="$f	page-trail"$'\n'; fi
done < <(grep -rlE '<([A-Za-z]*PageTemplate|RecordPage)' --include='*.tsx' "${roots[@]}" 2>/dev/null | grep -vE "$EXCLUDE_RE:" | grep -vE '^[^:]*[.](test|spec|stories)[.]tsx$|(^|/)(__tests__|__mocks__|__fixtures__|test|tests|node_modules)/' || true)

# File-level rule select-entity-list (mirrors scanSelectEntity in the spec): a <Select (or `Select as X` alias)
# opening tag, read from '<Select' to the first '>' at {} depth 0 (cap 60 lines), whose options= head is a tenant
# data list (not an enum-named list, no comb-exception marker in the tag) must be a searchable Combobox (§8.12).
while IFS= read -r f; do
  if awk '
    function readtag(i, col,    j, k, line, c, d, q, tag, n) {
      tag=""; d=0; q=""
      for (j=i; j<=NR && j<i+60; j++) {
        line=L[j]; n=length(line)
        for (k=(j==i ? col : 1); k<=n; k++) {
          c=substr(line,k,1)
          if (q != "") { tag=tag c; if (c==q) q=""; continue }
          if (d==0 && c=="/" && substr(line,k+1,1)=="/") { tag=tag substr(line,k); break }
          tag=tag c
          if (c=="{") d++
          else if (c=="}") { if (d>0) d-- }
          else if (d==0 && (c=="\"" || c=="\047")) q=c
          else if (d==0 && c==">") return tag
        }
        tag=tag "\n"
      }
      return tag
    }
    { L[NR]=$0 }
    END {
      S=""; for (i=1;i<=NR;i++) S=S L[i] "\n"
      alias=""
      if (match(S, /(^|[^A-Za-z0-9_$])Select[ \t]+as[ \t]+[A-Za-z_][A-Za-z0-9_]*/)) { a=substr(S,RSTART,RLENGTH); sub(/.*[ \t]/,"",a); if (a!="Select") alias="|" a }
      tagre="<(Select" alias ")([^A-Za-z0-9_.]|$)"
      enumre="(^|[._$])(type|status|method|mode|kind|level|frequency|period|unit|basis|treatment)(s|es)?([^a-z]|$)|(Type|Status|Method|Mode|Kind|Level|Frequency|Period|Unit|Basis|Treatment)(s|es)?([^a-z]|$)"
      ent1="^([A-Za-z0-9_$.]*[._])?(account|vendor|supplier|customer|contact|tax|currenc|bank|costCent|cost_cent|project|fund|ledger|product|warehouse|employee|people|person)"
      ent2="^[A-Za-z0-9_$.]*(Account|Vendor|Supplier|Customer|Contact|Tax|Currenc|Bank|CostCent|Project|Fund|Ledger|Product|Warehouse|Employee|People|Person)"
      for (i=1;i<=NR;i++) {
        t=L[i]
        if (t ~ /^[ \t]*(\/\/|\/\*|\*|\{\/\*)/ || index(t,"comb-exception")>0) continue
        if (!match(t, tagre)) continue
        last=substr(t,RSTART+RLENGTH-1,1)
        col=(last ~ /[A-Za-z0-9_]/) ? RSTART+RLENGTH : RSTART+RLENGTH-1
        tag=readtag(i,col)
        if (index(tag,"comb-exception")>0) continue
        if (!match(tag, /(^|[^A-Za-z0-9_$])options=[{]/)) continue
        rest=substr(tag,RSTART+RLENGTH)
        sub(/^([ \t\n]|\[|\(|\.\.\.)*/,"",rest)
        match(rest,/^[A-Za-z0-9_$.]*/); head=substr(rest,1,RLENGTH)
        if (head ~ enumre) continue
        if (head ~ ent1 || head ~ ent2) bad=1
      }
      exit bad?0:1
    }' "$f"; then pairs+="$f	select-entity-list"$'\n'; fi
done < <(grep -rlE '<Select|Select[[:blank:]]+as[[:blank:]]' --include='*.tsx' "${roots[@]}" 2>/dev/null | grep -vE '^[^:]*[.](test|spec|stories)[.]tsx$|(^|/)(__tests__|__mocks__|__fixtures__|test|tests|node_modules)/' || true)

# Emit sorted JSON: { "file": ["rule", ...], ... }
printf '%s' "$pairs" | { grep -v '^$' || true; } | sort -u | {
  printf '{'
  prev=""; first_file=1
  while IFS=$'\t' read -r file rule; do
    if [ "$file" != "$prev" ]; then
      [ -n "$prev" ] && printf ']'
      [ $first_file -eq 1 ] && first_file=0 || printf ','
      printf '\n  "%s": ["%s"' "$file" "$rule"
      prev="$file"
    else
      printf ', "%s"' "$rule"
    fi
  done
  [ -n "$prev" ] && printf ']\n'
  printf '}\n'
}
