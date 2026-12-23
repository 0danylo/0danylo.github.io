// Shows a button's effect while it is hovered or focused. The effects are in js/effects/.
(() => {
"use strict";
const { burst, links, canHover, effects } = hub;

// Clicking a hovered button focuses it, which fires show() again; leave the effect running.
function show(a) {
  if (hub.current === a && burst.querySelector(".on")) return;
  clear();
  hub.fractalField.stop();
  hub.current = a;
  document.body.dataset.show = a.dataset.show;
  effects[a.dataset.show].show(a);
}

function clear() {
  hub.current = null;
  delete document.body.dataset.show;
  for (const el of burst.querySelectorAll(".on")) el.classList.remove("on");
  for (const e of Object.values(effects)) if (e.hide) e.hide();
}

// after a hover the background fractals start over, fading in one by one
function hide() {
  clear();
  hub.fractalField.start();
}

// Start loading what the effects need once the pointer moves or a button gets focus.
const preload = () => { for (const e of Object.values(effects)) if (e.preload) e.preload(); };
if (canHover) addEventListener("pointermove", preload, { once: true, passive: true });
for (const a of links.querySelectorAll("a[data-show]")) {
  a.addEventListener("mouseenter", () => show(a));
  a.addEventListener("focus", () => { preload(); show(a); });
  // only hide this button's own effect: clicking another button blurs this one first
  a.addEventListener("mouseleave", () => { if (hub.current === a) hide(); });
  a.addEventListener("blur", () => { if (hub.current === a) hide(); });
}
})();
