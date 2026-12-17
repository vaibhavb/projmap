# projmap

Projection mapping in WebGL2 with a phone as the remote editor. Zero dependencies (Node 18+).

```
phone (Safari)  --POST /state-->  server.js  --SSE-->  display page (projector output)
 /control                         state.json            /  (fullscreen, WebGL mesh warp)
```

## Run
```bash
npm start            # or: node server.js
```
- **Projector:** open `http://localhost:8000/` on the machine connected to the projector, press `f`.
- **Phone:** open the `…/control` URL the server prints (same Wi-Fi). Add to Home Screen for a full-screen app.
- Optional lock: `TOKEN=secret npm start`, then open `…/control?token=secret` on the phone. The token guards writes (mesh, upload, delete), not viewing.

## Phone controls
- Drag on the mini-map: the nearest point moves by your finger's *movement* (no jump, no finger on top of it).
- Arrow pad nudges the selected point (hold to repeat); step is 1 / 4 / 16 px.
- ◀ pt / pt ▶ step through points. `+ points` / `− points` change density (2x2 to 9x9, shape kept).
- Flatten rebuilds the interior as a perspective plane from the 4 corners. Grid and Handles toggle the test grid and the handle overlay on the projector. Reset returns to 4x4.

## Content picker (phone, Content tab)
- Patterns: Test (animated grid), White, Black, Bars, Checker. Solid color via the color picker.
- Library: tap a file to project it, ✕ to delete. Upload from the phone's camera roll or Files; the new file starts playing when the upload finishes.
- Audio toggle (off by default). Videos loop. Files live in `content/` on the machine running the server (override with `CONTENT_DIR`, upload cap `MAX_UPLOAD_MB`, default 1024).
- Content is stretched to fill the mesh, so make it match the surface's aspect ratio.
- Formats: mp4, m4v, mov, webm, jpg, png, gif, webp. Use H.264 video: iPhone's default HEVC .mov may not play in Chromium. (Settings > Camera > Formats > Most Compatible, or convert: `ffmpeg -i in.mov -c:v libx264 -pix_fmt yuv420p out.mp4`.)

Workflow: pin the 4 corners, add points where the surface curves, pull points to follow it.

## Display keys
`f` fullscreen, `h` hide the on-screen help.
## Raspberry Pi
Runs on a Pi 4 or 5 (64-bit Raspberry Pi OS, labwc desktop with autologin, Chromium). No internet needed once installed.
```bash
rsync -a --exclude .git --exclude content --exclude state.json ./ pi@HOST:projmap/
ssh pi@HOST 'sudo apt-get install -y nodejs && sudo install -m 644 ~/projmap/deploy/projmap.service /etc/systemd/system/ && sudo systemctl enable --now projmap'
ssh pi@HOST 'mkdir -p ~/.config/labwc && echo "$HOME/projmap/deploy/kiosk.sh &" > ~/.config/labwc/autostart'
```
`deploy/projmap.service` runs the server at boot (edit `User` and paths for your user). `deploy/kiosk.sh` waits for the server, then opens the projector page full-screen. Reboot to start the kiosk. The phone URL is `http://<hostname>.local:8000/control` (mDNS), so it survives network changes. `state.json` and `content/` persist across reboots.

## Notes
- Use HDMI to the projector and turn off its own keystone; correct in software.
- AirPlay/Cast adds too much latency for live mapping.
- No auth beyond the optional token, so keep it on a trusted LAN.
- `node test.js` checks the mesh math and a server round trip.

## Next
Multiple surfaces and masks, OSC, camera calibration, content aspect fit options.
