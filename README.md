# projmap

Single-surface mesh-warp projection mapping in WebGL2 (corner-pin plus curved surfaces). No build step.

## Run
```bash
python3 -m http.server 8000
# open http://localhost:8000, drag the window to the projector display, press f
```

## Keys
| Key | Action |
|---|---|
| drag | move a control point |
| click / Tab / Shift+Tab | select a point |
| arrows | nudge selected point (shift = 10 px) |
| `[` / `]` | fewer / more control points (2x2 to 9x9, resampled from the current surface) |
| p | flatten interior points into a perspective plane from the 4 corners |
| e | toggle edit handles |
| g | toggle test grid |
| r | reset (4x4 mesh) |
| f | fullscreen |
| h | hide help |

Drop a video or image file on the window to use it as content. Corners persist in localStorage.

## Notes
- Use HDMI to the projector as an extended display. AirPlay/Cast adds too much latency.
- Turn off the projector's own keystone; correct in software.
- How it works: a grid of control points defines a Catmull-Rom surface (it passes through every point). `main.js` samples it into a 64x64 triangle mesh each frame and draws the content texture on it. The initial mesh is seeded through a homography, so the starting corner-pin is perspective-correct; `p` re-flattens it.
- Workflow: pin the 4 corners first, press `]` to add points, then pull points to follow curves.

## Next
Multiple surfaces, per-surface masks, OSC/WebSocket control, webcam calibration.
