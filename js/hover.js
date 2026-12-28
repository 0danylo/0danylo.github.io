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

// Touch screens have no hovering. The first tap on a button shows its effect and "Tap again"
// on the button; a second tap opens its page. Tapping anywhere else puts the page back, so the
// next tap on a button shows a new effect: a way to look through what each can make. A tap on
// another button shows that one's. From the keyboard (Enter) or with Ctrl, Cmd, Shift or Alt
// held, the link opens at once, as it does without JavaScript.
// The first tap is stopped on its way down to the button, so nothing on the button sees it:
// GoatCounter counts the tap that opens the page, not the ones that only look.
let armed = null;
function disarm() {
  if (!armed) return;
  armed.classList.remove("armed");
  armed = null;
}
function putBack() {
  if (!armed) return;
  disarm();
  hide();
}
if (!canHover) {
  for (const a of links.querySelectorAll("a[data-show]")) {
    const again = document.createElement("small");
    again.className = "again";
    again.textContent = "Tap again";
    a.appendChild(again);
  }
  links.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-show]");
    if (!a || a === armed || e.detail === 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    disarm();
    armed = a;
    a.classList.add("armed");
    show(a);
  }, true);
  addEventListener("pointerdown", (e) => { if (!(e.target.closest && e.target.closest("nav a[data-show]"))) putBack(); }, true);
  // back to this page from the cache with the Back button: as it was before the tap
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
  }
  a.addEventListener("focus", () => {
    if (!canHover && !a.matches(":focus-visible")) return;
    preload();
    show(a);
  });
  // only hide this button's own effect: clicking another button blurs this one first
  a.addEventListener("blur", () => { if (hub.current === a && !armed) hide(); });
}
})();
