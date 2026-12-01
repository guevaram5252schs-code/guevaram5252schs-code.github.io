# Form Coach

A camera-based workout coach that runs entirely in the phone's browser. It counts reps from body pose,
calls out form cues by voice, and runs a timed circuit like a trainer would.

- Pose model: MediaPipe Tasks Vision PoseLandmarker (WASM + WebGL), loaded from jsDelivr / Google's model bucket.
  All processing happens on the device; no video is uploaded anywhere.
- Rep counters + form cues: `src/pose-logic.js` (pure functions, unit-tested).
- Workouts as data: `src/workouts.js`. Add a day by adding an entry to `WORKOUTS`.
- Coach lines + cue rate limiting: `src/coach.js`.
- UI / camera / timer: `src/app.js`.

Static site, no build step. Needs HTTPS (or localhost) for the camera.

Tests: `npm test` (rep logic on synthetic landmark sequences) and
`tests/browser/e2e.mjs` (headless Chrome with a fake camera video).

URL flags: `?model=lite` (smaller/faster model), `?cpu=1` (skip the GPU delegate).
