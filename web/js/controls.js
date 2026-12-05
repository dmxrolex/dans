// Roaming controls for walking around the club.
//
// Phones (touch): a floating joystick on the left half of the screen (appears
//   where the thumb lands), swipe on the right half to turn the view.
// PC: WASD / arrow keys to move, drag with the mouse to look around,
//   Q / E to turn.
//
// controls.move  -> { x, y } in -1..1 (y = forward), already deadzoned
// controls.look  -> accumulated yaw/pitch deltas, read with takeLook()
// controls.enabled toggles everything (off while watching the show).

const DEAD = 0.12;

export class Controls {
  constructor(surface) {
    this.surface = surface;
    this.enabled = false;
    this.move = { x: 0, y: 0 };
    this.lookDX = 0; this.lookDY = 0;
    this.keys = new Set();
    this.stick = null;     // { id, x0, y0 }
    this.lookPtr = null;   // { id, x, y }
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

    surface.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.moveEv(e), { passive: true });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || this.typing(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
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
    this.stick = null; this.lookPtr = null;
    this.move.x = 0; this.move.y = 0;
    this.base.classList.remove('on');
    this.updateHint();
  }

  down(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      this.usedTouch = true;
      if (e.clientX < window.innerWidth * 0.45 && !this.stick) {
        this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
        this.base.style.left = e.clientX + 'px';
        this.base.style.top = e.clientY + 'px';
        this.knob.style.transform = 'translate(-50%, -50%)';
        this.base.classList.add('on');
        this.updateHint();
        return;
      }
      if (!this.lookPtr) this.lookPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    // mouse: drag anywhere to look
    if (e.button === 0 && !this.lookPtr) this.lookPtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  moveEv(e) {
    if (this.stick && e.pointerId === this.stick.id) {
      const R = 52;
      let dx = e.clientX - this.stick.x0, dy = e.clientY - this.stick.y0;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      let mx = dx / R, my = -dy / R;
      const m = Math.hypot(mx, my);
      if (m < DEAD) { mx = 0; my = 0; } else { const k = (m - DEAD) / (1 - DEAD) / m; mx *= k; my *= k; }
      this.move.x = mx; this.move.y = my;
    } else if (this.lookPtr && e.pointerId === this.lookPtr.id) {
      this.lookDX += e.clientX - this.lookPtr.x;
      this.lookDY += e.clientY - this.lookPtr.y;
      this.lookPtr.x = e.clientX; this.lookPtr.y = e.clientY;
    }
  }

  up(e) {
    if (this.stick && e.pointerId === this.stick.id) {
      this.stick = null;
      this.move.x = 0; this.move.y = 0;
      this.base.classList.remove('on');
      this.updateHint();
    }
    if (this.lookPtr && e.pointerId === this.lookPtr.id) this.lookPtr = null;
  }

  // Combined input for this frame: joystick or keys.
  read() {
    if (!this.enabled) return { x: 0, y: 0, turn: 0 };
    let x = this.move.x, y = this.move.y, turn = 0;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) y += 1;
    if (k.has('s') || k.has('arrowdown')) y -= 1;
    if (k.has('a')) x -= 1;
    if (k.has('d')) x += 1;
    if (k.has('arrowleft') || k.has('q')) turn -= 1;
    if (k.has('arrowright') || k.has('e')) turn += 1;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y, turn };
  }

  takeLook() {
    const r = { dx: this.lookDX, dy: this.lookDY };
    this.lookDX = 0; this.lookDY = 0;
    return r;
  }
}
