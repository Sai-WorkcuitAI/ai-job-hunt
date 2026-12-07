#!/usr/bin/env bash
# Installs the hourly contract-feed fetch as a user systemd timer.
# Run once on the machine that hosts the app, from the app directory:
#   bash scripts/install-feed-timer.sh
# It writes ~/.config/systemd/user/ai-job-hunt-feed.{service,timer} using the
# npm found on this shell's PATH, then enables the timer.
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NPM="$(command -v npm)"
NODE_DIR="$(dirname "$(command -v node)")"
UNIT_DIR="$HOME/.config/systemd/user"
mkdir -p "$UNIT_DIR"

cat > "$UNIT_DIR/ai-job-hunt-feed.service" <<UNIT
[Unit]
Description=AI Job Hunt: fetch new contract job postings
After=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$APP_DIR
Environment=PATH=$NODE_DIR:/usr/local/bin:/usr/bin:/bin
ExecStart=$NPM run --silent feed:fetch
TimeoutStartSec=20min
Nice=10
UNIT

cat > "$UNIT_DIR/ai-job-hunt-feed.timer" <<UNIT
[Unit]
Description=AI Job Hunt: hourly contract job fetch

[Timer]
OnCalendar=hourly
RandomizedDelaySec=10min
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now ai-job-hunt-feed.timer
systemctl --user list-timers ai-job-hunt-feed.timer --no-pager
echo "Installed. Logs: journalctl --user -u ai-job-hunt-feed -n 50"
