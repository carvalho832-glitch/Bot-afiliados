#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$HOME/.achou-levou/firecrawl"
mkdir -p "$root"; chmod 700 "$root"
read -r -s -p 'Cole sua chave Firecrawl (entrada oculta): ' key; printf '\n'
if [[ ! "$key" =~ ^fc-[A-Za-z0-9_-]{10,200}$ ]]; then echo 'Formato de chave inválido.'; exit 1; fi
tmp=$(mktemp "$root/.api.XXXXXX"); trap 'rm -f "$tmp"' EXIT
printf '%s' "$key" > "$tmp"; unset key; chmod 600 "$tmp"; mv "$tmp" "$root/api.key"
echo 'Chave Firecrawl armazenada com acesso restrito.'
