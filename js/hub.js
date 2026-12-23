// Shared by the scripts of the projects page. Each hover effect adds itself to hub.effects as
// { show(button), hide(), preload() } (only show is required), keyed by its button's data-show.
window.hub = {
  effects: {},
  field: document.getElementById("field"),
  burst: document.getElementById("burst"),
  links: document.getElementById("links"),
  still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  canHover: matchMedia("(hover: hover)").matches,
  rand: (lo, hi) => lo + Math.random() * (hi - lo),
  current: null,   // the button whose effect is showing, set by hover.js
  // While a Chaos game hover shows, its button can link to the explorer with that fractal's
  // settings. Off until the explorers read settings from the link.
  settingLinks: false,
};
