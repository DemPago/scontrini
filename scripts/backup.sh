#!/usr/bin/env bash
# Salva tabelle e file di produzione sul computer (mai nel repo: sono dati personali).
# Uso: ./scripts/backup.sh <project-ref> [cartella]
set -euo pipefail
ref="${1:?Manca il project ref di Supabase}"
dir="${2:-$HOME/Scontrini-backup/$(date +%F-%H%M)}"
umask 077
mkdir -p "$dir/file"
for t in profiles trips expenses expense_attachments user_settings; do
  supabase db query --remote="$ref" --read-only --output-format json "select * from public.$t" > "$dir/$t.json" \
    || { echo "Tabella $t non salvata" >&2; rm -f "$dir/$t.json"; }
done
for b in receipts exports; do
  supabase storage cp -r "ss:///$b" "$dir/file/$b" --experimental --remote="$ref" > /dev/null
done
echo "Backup in $dir"
