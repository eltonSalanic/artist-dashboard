# Nightly dump of a Railway Postgres database to Cloudflare R2.
# Runs as a Railway cron service ("DB Backup Prod"); see docs/database.md#backups.
FROM postgres:18-alpine
RUN apk add --no-cache rclone
COPY backup.sh /usr/local/bin/backup.sh
RUN chmod +x /usr/local/bin/backup.sh
CMD ["/usr/local/bin/backup.sh"]
