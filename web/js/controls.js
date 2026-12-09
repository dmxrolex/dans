// Roaming controls for walking around the club. Directions are screen directions
// (up = the way the camera looks).
//
// Phones (touch): a floating joystick where the thumb lands on the LEFT half of the
// screen; dragging on the RIGHT half (or a second finger) turns the camera (free look).
// PC: WASD / arrow keys to walk; moving the mouse over the club turns the camera
// (it keeps turning while the cursor rests at the left/right edge); holding the RIGHT
// button orbits the camera round your character (walking direction stays) and it
// swings back behind you on release. Left drag still turns too.
//
// controls.read() -> { x, y } in -1..1 (y = up the screen), already deadzoned
// controls.takeLook() -> { dx, dy } pixels dragged since the last call (free look)
// controls.enabled toggles everything (off while watching the show).

const DEAD = 0.12;
// Physical key, whatever the keyboard layout (on a Russian layout W types "ц"):
// KeyW -> 'w', ArrowUp -> 'arrowup', Digit1 -> '1', Space -> ' ', ShiftLeft -> 'shift'.
export function keyOf(e) {
  const c = e.code || '';
  if (c.startsWith('Key')) return c.slice(3).toLowerCase();
  if (c.startsWith('Digit')) return c.slice(5);
  if (c.startsWith('Numpad') && /\d$/.test(c)) return c.slice(-1);
  if (c.startsWith('Arrow')) return c.toLowerCase();
  if (c === 'Space') return ' ';
  if (c.startsWith('Shift')) return 'shift';
  if (c === 'Enter' || c === 'NumpadEnter') return 'enter';
  if (c === 'Escape') return 'escape';
  return (e.key || '').toLowerCase();
}
const BLOCK = 'button, a, input, textarea, select, label, [role="dialog"], [role="switch"], .ios-modal, #chatSheet, .tip-pop, #enter, .sheet, .who';

export class Controls {
  constructor(surface) {
    this.surface = surface;
    this.enabled = false;
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.stick = null;     // { id, x0, y0 }
    this.lookPtr = null;   // { id, x, y } finger / mouse turning the camera
    this.look = { dx: 0, dy: 0 };
    this.orbit = { dx: 0, dy: 0, on: false }; // right-button orbit round the character
    this.orbitPtr = null;
    this.mouse = null; // { x, y, free } last hover position (computer)
    this.usedTouch = false;

    // joystick visuals
    this.base = document.createElement('div');
    this.base.className = 'joy';
    this.base.innerHTML = '<div class="joy-knob"></div>';
    this.knob = this.base.firstChild;
    document.body.append(this.base);
    this.hint = document.createElement('div');
    this.hint.className = 'joy-hint';
    this.hint.innerHTML = '<div class="joy-knob"></div>';
    document.body.append(this.hint);

    surface.addEventListener('pointerdown', (e) => { this.tap0 = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; });
    // The stick can start anywhere on screen that isn't a button, a field or an
    // open panel (chat lines and HUD containers don't block it).
    window.addEventListener('pointerdown', (e) => { if (this.free(e.target)) this.down(e); }, true);
    // a quick touch/click that didn't move = a tap (opens a dancer's profile)
    window.addEventListener('pointerup', (e) => {
      const t = this.tap0;
      this.tap0 = null;
      if (!t || t.id !== e.pointerId || !this.onTap) return;
      if (performance.now() - t.t < 350 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 12) this.onTap(e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', (e) => this.moveEv(e), { passive: true });
    // computer: the camera follows the mouse (no button held) while it is over the club
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const free = this.enabled && this.free(e.target);
      this.mouse = { x: e.clientX, y: e.clientY, free };
      if (!free || e.buttons || this.lookPtr || this.orbitPtr) return;
      this.look.dx += (e.movementX || 0) * 0.55;
      this.look.dy += (e.movementY || 0) * 0.4;
    }, { passive: true });
    document.addEventListener('mouseleave', () => { this.mouse = null; });
    window.addEventListener('blur', () => { this.mouse = null; });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('contextmenu', (e) => { if (this.enabled && this.free(e.target)) e.preventDefault(); });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || this.typing(e)) return;
      const k = keyOf(e);
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(keyOf(e)));
    window.addEventListener('blur', () => this.keys.clear());
  }

  free(t) {
    if (t === this.surface) return true;
    return !(t && t.closest && t.closest(BLOCK));
  }

  typing(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) { this.release(); this.keys.clear(); }
    this.updateHint();
  }

  updateHint() {
    const touch = this.usedTouch || window.matchMedia('(pointer: coarse)').matches;
    this.hint.classList.toggle('on', this.enabled && touch && !this.stick);
  }

  release() {
    this.stick = null; this.lookPtr = null; this.orbitPtr = null; this.orbit.on = false;
    this.look.dx = 0; this.look.dy = 0;
    document.body.classList.remove('looking');
    this.move.x = 0; this.move.y = 0;
    this.base.classList.remove('on');
    this.updateHint();
  }

  down(e) {
    if (!this.enabled) return;
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    // mouse drag, the right half of a phone screen, or a second finger: free look
    if (!touch && e.button === 2) { // right button: orbit round the character
      this.orbitPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.orbit.on = true;
      document.body.classList.add('looking');
      return;
    }
    if (!touch || this.stick || e.clientX > window.innerWidth * 0.5) {
      if (!this.lookPtr && (touch || e.button === 0)) {
        this.lookPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
        if (!touch) document.body.classList.add('looking');
      }
      return;
    }
    this.usedTouch = true;
    this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    this.base.style.left = e.clientX + 'px';
    this.base.style.top = e.clientY + 'px';
    this.knob.style.transform = 'translate(-50%, -50%)';
    this.base.classList.add('on');
    this.updateHint();
  }

  moveEv(e) {
    const O = this.orbitPtr;
    if (O && e.pointerId === O.id) {
      this.orbit.dx += e.clientX - O.x; this.orbit.dy += e.clientY - O.y;
      O.x = e.clientX; O.y = e.clientY;
      if (!(e.buttons & 2)) { this.orbitPtr = null; this.orbit.on = false; document.body.classList.remove('looking'); }
      return;
    }
    const L = this.lookPtr;
    if (L && e.pointerId === L.id) {
      this.look.dx += e.clientX - L.x; this.look.dy += e.clientY - L.y;
      L.x = e.clientX; L.y = e.clientY;
      return;
    }
    if (!this.stick || e.pointerId !== this.stick.id) return;
    const R = 52;
    let dx = e.clientX - this.stick.x0, dy = e.clientY - this.stick.y0;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    // the ball stays inside the ring (owner 2026-12-09): it travels 28 px at most, while
    // the drag still reads the full 52 px for speed
    const kv = 28 / R;
    this.knob.style.transform = `translate(calc(-50% + ${(dx * kv).toFixed(1)}px), calc(-50% + ${(dy * kv).toFixed(1)}px))`;
    let mx = dx / R, my = -dy / R;
    const m = Math.hypot(mx, my);
    if (m < DEAD) { mx = 0; my = 0; } else { const k = (m - DEAD) / (1 - DEAD) / m; mx *= k; my *= k; }
    this.move.x = mx; this.move.y = my;
  }

  up(e) {
    if (this.orbitPtr && e.pointerId === this.orbitPtr.id && !(e.buttons & 2)) { this.orbitPtr = null; this.orbit.on = false; document.body.classList.remove('looking'); return; }
    if (this.lookPtr && e.pointerId === this.lookPtr.id) { this.lookPtr = null; document.body.classList.remove('looking'); return; }
    if (this.stick && e.pointerId === this.stick.id) {
      this.stick = null;
      this.move.x = 0; this.move.y = 0;
      this.base.classList.remove('on');
      this.updateHint();
    }
  }

  // camera turn since the last frame (Q/E keys turn too, ~2 rad/s)
  takeLook(dt = 0) {
    const out = { dx: this.look.dx, dy: this.look.dy, odx: this.orbit.dx, ody: this.orbit.dy, orbiting: this.orbit.on };
    this.look.dx = 0; this.look.dy = 0; this.orbit.dx = 0; this.orbit.dy = 0;
    // cursor resting at the left/right edge keeps turning (it can't move further)
    const M = this.mouse;
    if (this.enabled && M && M.free && !this.lookPtr && !this.orbitPtr) {
      const E = 36, w = window.innerWidth;
      if (M.x < E) out.dx -= 520 * dt * (1 - M.x / E);
      else if (M.x > w - E) out.dx += 520 * dt * (1 - (w - M.x) / E);
    }
    if (this.enabled) {
      if (this.keys.has('q')) out.dx -= 400 * dt;
      if (this.keys.has('e')) out.dx += 400 * dt;
    }
    return out;
  }

  // Combined input for this frame: joystick or keys.
  read() {
    if (!this.enabled) return { x: 0, y: 0 };
    let x = this.move.x, y = this.move.y;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) y += 1;
    if (k.has('s') || k.has('arrowdown')) y -= 1;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y };
  }
}
