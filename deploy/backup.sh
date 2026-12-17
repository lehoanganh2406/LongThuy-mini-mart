#!/bin/sh
# Sao lưu PostgreSQL (định dạng custom, nén) và xóa bản cũ hơn BACKUP_KEEP_DAYS ngày.
# Khôi phục: xem docs/deploy.md
set -eu
STAMP=$(date +%Y%m%d-%H%M%S)
FILE="/backups/${PGDATABASE}-${STAMP}.dump"
pg_dump --format=custom --compress=9 --file="$FILE.partial"
mv "$FILE.partial" "$FILE"   # chỉ đổi tên khi dump xong → không có bản sao lưu dở dang
# Ảnh sản phẩm
if [ -d /media ]; then
  tar -czf "/backups/media-${STAMP}.tar.gz.partial" -C /media . && mv "/backups/media-${STAMP}.tar.gz.partial" "/backups/media-${STAMP}.tar.gz"
fi
find /backups \( -name "${PGDATABASE}-*.dump" -o -name "media-*.tar.gz" \) -mtime +"${BACKUP_KEEP_DAYS:-14}" -delete
echo "$(date -Iseconds) backup OK: $FILE ($(du -h "$FILE" | cut -f1))"
