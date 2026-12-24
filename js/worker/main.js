// The chaos game worker. Each part is in its own file; this only routes messages.
"use strict";
importScripts("engine.js", "live.js", "solids.js");

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === "points3d") { points3d(m); return; }   // solids.js
  if (m.canvas) { live(m); return; }                    // live.js
  if (m.type === "go") { if (self.go) self.go(); return; }   // live.js, a hover got ready ahead
  if (m.type === "pick") { pickStill(m); return; }      // live.js
  still(m);                                             // engine.js
};
