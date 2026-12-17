# projmap

Single-surface corner-pin projection mapping in WebGL2. No build step.

## Run
```bash
python3 -m http.server 8000
# open http://localhost:8000, drag the window to the projector display, press f
```

## Keys
| Key | Action |
|---|---|
| drag | move a corner |
| 1-4 | select corner (TL, TR, BR, BL) |
| arrows | nudge selected corner (shift = 10 px) |
| e | toggle edit handles |
| g | toggle test grid |
| r | reset corners |
| f | fullscreen |
| h | hide help |

Drop a video or image file on the window to use it as content. Corners persist in localStorage.

## Notes
- Use HDMI to the projector as an extended display. AirPlay/Cast adds too much latency.
- Turn off the projector's own keystone; correct in software.
- How it works: `main.js` computes a unit-square-to-quad homography, inverts it, and the fragment shader maps each output pixel back to texture UV (outside 0..1 is black).

## Next
Multiple surfaces, mesh warp for curves, per-surface masks, OSC/WebSocket control, webcam calibration.
