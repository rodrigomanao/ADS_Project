#!/bin/sh
# Database backups of one environment (013, RNF-14). Run by the `backup` service of infra/dev/compose.yaml.
#
#   backup.sh          one dump every BACKUP_INTERVAL seconds (default a day), the first one at start
#   backup.sh once     one dump, then exit (deploy.sh, before a deployment changes the schema)
#
# Each dump is `pg_dump --format=custom` of the whole database (every schema: core, ticketing, notification) in
# /backups (BACKUP_DIR on the VM: ~/metro-state/<env>/backups). Dumps older than BACKUP_KEEP_DAYS (default 14) are
# deleted. Restore: Documentation/Pipeline.md §11, "Backups".
set -eu

dump() {
  name="metro-$(date -u +%Y%m%dT%H%M%SZ)${1:+-$1}.dump"
  if pg_dump --host=db --username=metro --dbname=metro --format=custom --file="/backups/$name.part"; then
    mv "/backups/$name.part" "/backups/$name"
    echo "backup: wrote $name ($(du -h "/backups/$name" | cut -f1))"
  else
    rm -f "/backups/$name.part"
    echo "backup: pg_dump failed" >&2
    return 1
  fi
  find /backups -name 'metro-*.dump' -mtime +"${BACKUP_KEEP_DAYS:-14}" -print -delete | sed 's/^/backup: deleted /'
}

if [ "${1:-}" = once ]; then
  dump "${2:-}"
  exit
fi

while true; do
  dump || true
  sleep "${BACKUP_INTERVAL:-86400}"
done
