// Injected once per click. Finds overlays, hides them, and makes the page usable again.
// It leaves nothing running and its only output is the number of overlays it hid.

(() => {
  const NUISANCE =
    /cookie|consent|gdpr|ccpa|onetrust|sp_message|newsletter|subscri|sign[ -]?up|paywall|adblock|ad blocker/i;
  const DIALOG = 'dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';
  const MAIN = 'main, [role="main"], article';

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const root = document.documentElement;
  const body = document.body;
  if (!body) return 0;

  const force = (el, prop, value) => el.style.setProperty(prop, value, "important");
  const textLength = (el) => (el.innerText || "").trim().length;
  const pageText = textLength(body);

  const locked = [root, body].some((el) => {
    const s = getComputedStyle(el);
    return /hidden|clip/.test(s.overflowY) || s.position === "fixed";
  });

  // The part of an element that is actually on screen.
  function visibleBox(el) {
    const r = el.getBoundingClientRect();
    const left = Math.max(r.left, 0);
    const top = Math.max(r.top, 0);
    const right = Math.min(r.right, vw);
    const bottom = Math.min(r.bottom, vh);
    if (right - left < 1 || bottom - top < 1) return null;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  // Like Node.contains, but also looks through shadow DOM boundaries.
  function holds(ancestor, node) {
    for (let n = node; n; n = n.parentNode || n.host) if (n === ancestor) return true;
    return false;
  }

  function topmostAt(x, y) {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }

  // Is this element in front of the page, rather than a backdrop behind it?
  function isInFront(el, box) {
    let hits = 0;
    for (const fx of [0.1, 0.5, 0.9]) {
      for (const fy of [0.1, 0.5, 0.9]) {
        const hit = topmostAt(box.left + box.width * fx, box.top + box.height * fy);
        if (hit && holds(el, hit)) hits++;
      }
    }
    return hits >= 3;
  }

  // Some sites put the whole page inside one full-screen box. Never remove that.
  function isThePageItself(el) {
    if (el.matches(DIALOG)) return false;
    if (el.matches(MAIN) || el.querySelector(MAIN)) return true;
    const own = textLength(el);
    return own > 1500 && own > pageText * 0.6;
  }

  function isOverlay(el, style) {
    if (el.matches("dialog[open]:modal")) return true;
    if (style.position !== "fixed" && style.position !== "absolute" && style.position !== "sticky") {
      return false;
    }
    const z = parseInt(style.zIndex, 10) || 0;
    if (z < 0 || style.visibility === "hidden" || style.opacity === "0") return false;
    const box = visibleBox(el);
    if (!box || isThePageItself(el)) return false;

    const area = (box.width * box.height) / (vw * vh);
    const dialog = el.matches(DIALOG);
    const centered =
      box.left < vw / 2 && box.right > vw / 2 && box.top < vh / 2 && box.bottom > vh / 2;

    // Dimmers often ignore the mouse, so hit testing cannot see them. Trust z-index there.
    const inFront = style.pointerEvents === "none" ? z > 0 : isInFront(el, box);
    if (!inFront) return false;

    if (dialog && (style.position === "fixed" || centered)) return true;
    if (style.position === "fixed" && (area >= 0.5 || (centered && area >= 0.04))) return true;
    if (style.position === "absolute" && area >= 0.5 && z > 0 && (locked || z >= 100)) return true;

    // Banners and corner cards: only when they look like one, so menus and headers survive.
    if (style.position !== "absolute" && area >= 0.02) {
      if (el.matches("header, nav") || el.querySelector("nav")) return false;
      const label = [el.id, el.getAttribute("class"), el.title, el.innerText].join(" ");
      return NUISANCE.test(label);
    }
    return false;
  }

  function findOverlays(start) {
    const found = [];
    const queue = [start];
    while (queue.length) {
      const node = queue.pop();
      for (const el of node.children) {
        const style = getComputedStyle(el);
        if (style.display === "none") continue;
        if (el instanceof HTMLElement && isOverlay(el, style)) {
          found.push(el);
          continue; // its children go with it
        }
        queue.push(el);
        if (el.shadowRoot) queue.push(el.shadowRoot);
      }
    }
    return found;
  }

  function unlockScrolling() {
    const offset = getComputedStyle(body).position === "fixed" ? -parseInt(body.style.top, 10) || 0 : 0;
    for (const el of [root, body]) {
      const style = getComputedStyle(el);
      if (style.position === "fixed") force(el, "position", "static");
      if (/hidden|clip/.test(style.overflowY)) {
        force(el, "overflow-y", "auto");
        force(el, "height", "auto");
      }
      if (style.touchAction === "none") force(el, "touch-action", "auto");
    }
    if (offset > 0) window.scrollTo(0, offset);
  }

  // Undo what popups do to the page behind them: blur it, or make it unclickable.
  function restorePage() {
    for (const el of [body, ...body.querySelectorAll("*")]) {
      if (!(el instanceof HTMLElement)) continue;
      const style = getComputedStyle(el);
      const wide = el.offsetWidth >= vw * 0.5 && el.offsetHeight >= vh * 0.3;
      if (!wide) continue;
      if (style.filter.includes("blur")) force(el, "filter", "none");
      if (el.inert) el.inert = false;
      if (el === body || el.matches(MAIN) || el.parentElement === body) {
        if (style.pointerEvents === "none") force(el, "pointer-events", "auto");
        if (style.userSelect === "none") force(el, "user-select", "auto");
      }
    }
  }

  // Hiding one layer can reveal another underneath, so look again a few times.
  let removed = 0;
  for (let pass = 0; pass < 5; pass++) {
    const overlays = findOverlays(body);
    if (!overlays.length) break;
    for (const el of overlays) {
      // An open modal dialog keeps the page frozen even when hidden, so close it too.
      if (el.matches("dialog[open]")) el.close();
      force(el, "display", "none");
    }
    removed += overlays.length;
  }

  unlockScrolling();
  restorePage();
  return removed;
})();
