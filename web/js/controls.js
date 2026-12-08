// Roaming controls for walking around the club. The view is top-down, so
// directions are screen directions (up = towards the stage).
//
// Phones (touch): a floating joystick that appears where the thumb lands.
// PC: WASD / arrow keys.
//
// controls.read() -> { x, y } in -1..1 (y = up the screen), already deadzoned
// controls.enabled toggles everything (off while watching the show).

const DEAD = 0.12;
const BLOCK = 'button, a, input, textarea, select, label, [role="dialog"], [role="switch"], .ios-modal, #chatSheet, .tip-pop, #enter, .sheet, .who';

export class Controls {
  constructor(surface) {
    this.surface = surface;
    this.enabled = false;
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.stick = null;     // { id, x0, y0 }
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
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || this.typing(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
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
    this.stick = null;
    this.move.x = 0; this.move.y = 0;
    this.base.classList.remove('on');
    this.updateHint();
  }

  down(e) {
    if (!this.enabled || this.stick) return;
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    this.usedTouch = true;
    this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    this.base.style.left = e.clientX + 'px';
    this.base.style.top = e.clientY + 'px';
    this.knob.style.transform = 'translate(-50%, -50%)';
    this.base.classList.add('on');
    this.updateHint();
  }

  moveEv(e) {
    if (!this.stick || e.pointerId !== this.stick.id) return;
    const R = 52;
    let dx = e.clientX - this.stick.x0, dy = e.clientY - this.stick.y0;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    let mx = dx / R, my = -dy / R;
    const m = Math.hypot(mx, my);
    if (m < DEAD) { mx = 0; my = 0; } else { const k = (m - DEAD) / (1 - DEAD) / m; mx *= k; my *= k; }
    this.move.x = mx; this.move.y = my;
  }

  up(e) {
    if (this.stick && e.pointerId === this.stick.id) this.release();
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
