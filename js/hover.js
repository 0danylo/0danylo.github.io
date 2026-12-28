// Shows a button's effect while it is hovered or focused. The effects are in js/effects/.
(() => {
"use strict";
const { burst, links, canHover, effects } = hub;

// Clicking a hovered button focuses it, which fires show() again; leave the effect running.
// Returns the effect's promise that it has drawn in, if it was shown now.
function show(a) {
  if (hub.current === a && burst.querySelector(".on")) return null;
  clear();
  hub.fractalField.stop();
  hub.current = a;
  document.body.dataset.show = a.dataset.show;
  return effects[a.dataset.show].show(a);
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

// With a mouse the buttons drop their href, so the browser shows no link in the bottom corner
// while one is hovered. Clicks and Enter open the address instead: in a new tab with Ctrl, Cmd
// or Shift, or by middle click. A right click puts the href back for the menu (open in new tab,
// copy link) until the pointer leaves. Without a mouse, and without JavaScript, they stay links.
function linkWithoutHref(a) {
  hub.setLink(a, a.href);
  a.removeAttribute("href");
  a.tabIndex = 0;
  a.setAttribute("role", "link");
  const open = (e) => {
    if (a.hasAttribute("href")) return;   // put back for a right click: the browser opens it
    const url = a.dataset.href;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) window.open(url, "_blank", "noopener");
    else location.href = url;
  };
  a.addEventListener("click", open);
  a.addEventListener("keydown", (e) => { if (e.key === "Enter") open(e); });
  // middle click: no scrolling by mouse, then a new tab
  a.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
  a.addEventListener("auxclick", (e) => { if (e.button === 1 && !a.hasAttribute("href")) { e.preventDefault(); open(e); } });
  a.addEventListener("contextmenu", () => { a.href = a.dataset.href; });
  a.addEventListener("mouseleave", () => a.removeAttribute("href"));
}

// Touch screens have no hovering, so a tap shows the button's effect, drawn in about 1 s
// (hub.build), and opens its page once the effect says it has drawn in, or after CAP ms if it
// hasn't by then. Tapping it again opens the page at once. Tapping anywhere else, or coming back
// to this page with the Back button, puts the page back as it was. With Ctrl, Cmd, Shift or Alt
// held, the link opens as usual, at once.
const CAP = 3000;
let opening = null;
function tap(a, e) {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (opening && opening.a === a) { go(); return; }
  if (opening) clearTimeout(opening.cap);
  const it = { a, cap: 0 };
  opening = it;
  const drawn = show(a) || new Promise((res) => setTimeout(res, hub.build));
  const open = () => { if (opening === it) go(); };
  Promise.resolve(drawn).then(open);
  it.cap = setTimeout(open, CAP);
}
// While the chaos effects show, their button links to the explorer with what is on screen.
function go() {
  clearTimeout(opening.cap);
  location.href = opening.a.dataset.href || opening.a.href;
}
function putBack() {
  if (!opening) return;
  clearTimeout(opening.cap);
  opening = null;
  hide();
}
if (!canHover) {
  addEventListener("pointerdown", (e) => { if (!(e.target.closest && e.target.closest("nav a[data-show]"))) putBack(); }, true);
  // Back to this page from the cache: it would still show the effect, and its timers would go on
  addEventListener("pagehide", () => { if (opening) clearTimeout(opening.cap); });
  addEventListener("pageshow", (e) => { if (e.persisted) putBack(); });
}

// Start loading what the effects need once the pointer moves or a button gets focus. Touch
// screens have no pointer to move first, so there it starts soon after the page has loaded.
const preload = () => { for (const e of Object.values(effects)) if (e.preload) e.preload(); };
if (canHover) addEventListener("pointermove", preload, { once: true, passive: true });
else if (document.readyState === "complete") setTimeout(preload, 300);
else addEventListener("load", () => setTimeout(preload, 300), { once: true });
// With a mouse, the buttons and the pointer fade out after a moment with no input, also while a
// button is hovered or focused: its effect stays. Moving or clicking the mouse or scrolling brings
// both back. A key (Tab, Enter; not Ctrl, Shift, Alt or Cmd alone) brings the buttons back but
// hides the pointer at once, until the mouse moves.
// Moves that don't change the pointer's place are ignored: browsers send those when the page
// changes under a still pointer.
if (canHover) {
  const IDLE_MS = 1500, body = document.body;
  let timer = 0, px = -1, py = -1;
  const wake = (e) => {
    if (e && e.type === "pointermove") {
      if (e.clientX === px && e.clientY === py) return;
      px = e.clientX; py = e.clientY;
    }
    const key = e && e.type === "keydown";
    if (key && ["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
    body.classList.remove("idle");
    body.classList.toggle("nocursor", key);
    clearTimeout(timer);
    timer = setTimeout(() => body.classList.add("idle", "nocursor"), IDLE_MS);
  };
  for (const ev of ["pointermove", "pointerdown", "wheel", "keydown"]) addEventListener(ev, wake, { passive: true });
  wake();
}

// On touch screens a tap would also fire mouseenter and focus; the tap shows the effect there
// instead (iPhones also hold back the click when a first touch changes the page). Focus from
// a keyboard still shows it.
for (const a of links.querySelectorAll("a[data-show]")) {
  if (canHover) {
    linkWithoutHref(a);
    a.addEventListener("mouseenter", () => show(a));
    a.addEventListener("mouseleave", () => { if (hub.current === a) hide(); });
  } else a.addEventListener("click", (e) => tap(a, e));
  a.addEventListener("focus", () => {
    if (!canHover && !a.matches(":focus-visible")) return;
    preload();
    show(a);
  });
  // only hide this button's own effect: clicking another button blurs this one first
  a.addEventListener("blur", () => { if (hub.current === a && !opening) hide(); });
}
})();
