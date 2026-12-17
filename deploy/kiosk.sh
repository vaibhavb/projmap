#!/bin/sh
# Full-screen projector page. Started from ~/.config/labwc/autostart.
until curl -sf http://localhost:8000/info >/dev/null; do sleep 1; done
exec chromium --kiosk --noerrdialogs --disable-infobars --no-first-run \
  --disable-session-crashed-bubble --password-store=basic \
  --autoplay-policy=no-user-gesture-required \
  --overscroll-history-navigation=0 --disable-pinch \
  --user-data-dir="$HOME/.config/projmap-chromium" \
  http://localhost:8000/
