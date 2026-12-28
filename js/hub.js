// Shared by the scripts of the home page. Each hover effect adds itself to hub.effects as
// { show(button), hide(), preload() } (only show is required), keyed by its button's data-show.
window.hub = {
  effects: {},
  field: document.getElementById("field"),
  burst: document.getElementById("burst"),
  links: document.getElementById("links"),
  still: matchMedia("(prefers-reduced-motion: reduce)").matches,
  canHover: matchMedia("(hover: hover)").matches,
  // How long the effects take to draw in, in ms. Touch screens have no hovering: a tap shows a
  // button's effect and opens its page once it has drawn in (hover.js), so there it is quicker.
  // Each effect's show() returns a promise that settles when it has.
  build: matchMedia("(hover: hover)").matches ? 1500 : 1000,
  rand: (lo, hi) => lo + Math.random() * (hi - lo),
  current: null,   // the button whose effect is showing, set by hover.js
  // While a Chaos game hover shows, its button links to the explorer with that fractal's
  // settings and view, so a click opens the same fractal there
  settingLinks: true,
  // Points a button at url. On mouse devices the buttons keep their address in data-href, not
  // href, so the browser shows no link in the bottom corner while one is hovered (see hover.js).
  setLink(a, url) {
    a.dataset.href = url;
    if (a.hasAttribute("href")) a.href = url;
  },
};
