// Teleport (owner 2026-12-09): one round button in the middle of the bottom HUD, in
// every mode (it's always your way home). Tap: tall destination cards float up and fan
// out in a swipeable row; tap a card to travel; tap the button again to close. The
// place you're in shows as a punched ticket ("You're here") and can't be picked.

const CARDS = [
  { id: 'club', title: 'Club', sub: 'Dance floor · live DJ', art: 'club', icon: '🪩' },
  { id: 'farm', title: 'Farm', sub: 'Your own land', art: 'farm', icon: '🌾' },
  { id: 'soon1', title: 'Coming soon', sub: 'New place', art: 'soon', icon: '🏝️', soon: true },
  { id: 'soon2', title: 'Coming soon', sub: 'New place', art: 'soon', icon: '🏙️', soon: true },
  { id: 'soon3', title: 'Coming soon', sub: 'New place', art: 'soon', icon: '🏔️', soon: true },
];

export class Teleport {
  constructor({ onGo, here, play, haptic }) {
    Object.assign(this, { onGo, here, play, haptic });
    const b = this.btn = document.createElement('button');
    b.id = 'tpBtn'; b.type = 'button'; b.dataset.sfx = 'none'; b.setAttribute('aria-label', 'Teleport: travel to another place');
    b.innerHTML = '<span class="tp-c"><i class="tp-sw"></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c2.6 2.2 4 5 4 8.5s-1.4 6.3-4 8.5c-2.6-2.2-4-5-4-8.5s1.4-6.3 4-8.5z"/><circle cx="12" cy="12" r="2.2"/><path d="M3.5 12h3M17.5 12h3"/></svg></span>';
    document.body.appendChild(b);
    const d = this.deck = document.createElement('div');
    d.id = 'tpDeck'; d.className = 'hidden';
    d.innerHTML = `<div class="tp-head"><b>Teleport</b><small>Swipe · tap a place to go</small></div><div class="tp-row"></div>`;
    document.body.appendChild(d);
    this.row = d.querySelector('.tp-row');
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
    d.addEventListener('pointerdown', (e) => e.stopPropagation());
    d.addEventListener('click', (e) => { if (e.target === d) this.close(); });
    this.row.addEventListener('scroll', () => this.shape(), { passive: true });
    this.fx = document.createElement('div'); this.fx.id = 'tpFx'; document.body.appendChild(this.fx);
  }

  get isOpen() { return !this.deck.classList.contains('hidden') && !this.deck.classList.contains('closing'); }
  toggle() { if (this.isOpen) this.close(); else this.open(); }

  open() {
    const here = this.here();
    this.row.innerHTML = CARDS.map((c, i) => `<button class="tp-card art-${c.art}${c.id === here ? ' here' : ''}${c.soon ? ' soon' : ''}" data-id="${c.id}" style="--i:${i}" ${c.id === here || c.soon ? 'aria-disabled="true"' : ''}>
        <span class="tp-art"><i class="tp-icon">${c.icon}</i></span>
        <span class="tp-info"><span class="tp-cut" aria-hidden="true"></span><b>${c.title}</b><small>${c.sub}</small>
        <em>${c.id === here ? "You're here" : c.soon ? '🔒 Soon' : 'Go →'}</em></span>
      </button>`).join('');
    this.row.querySelectorAll('.tp-card').forEach((el) => el.addEventListener('click', () => this.pick(el.dataset.id)));
    this.deck.classList.remove('hidden', 'closing');
    this.btn.classList.add('on');
    // start with the place you're in centred
    const idx = Math.max(0, CARDS.findIndex((c) => c.id === here));
    requestAnimationFrame(() => {
      const el = this.row.children[idx];
      if (el) this.row.scrollLeft = el.offsetLeft - (this.row.clientWidth - el.offsetWidth) / 2;
      this.shape();
    });
    this.play('open'); this.haptic('light');
  }

  close() {
    if (!this.isOpen) return;
    this.deck.classList.add('closing');
    this.btn.classList.remove('on');
    clearTimeout(this.ct);
    this.ct = setTimeout(() => { this.deck.classList.remove('closing'); this.deck.classList.add('hidden'); }, 260);
    this.play('close');
  }

  // carousel feel: cards away from the middle shrink, tilt and dim
  shape() {
    const mid = this.row.scrollLeft + this.row.clientWidth / 2;
    for (const el of this.row.children) {
      const c = el.offsetLeft + el.offsetWidth / 2, k = Math.max(-1, Math.min(1, (c - mid) / (el.offsetWidth * 1.6)));
      el.style.setProperty('--k', k.toFixed(3));
      el.style.setProperty('--a', Math.abs(k).toFixed(3));
    }
  }

  pick(id) {
    const c = CARDS.find((x) => x.id === id);
    if (!c) return;
    if (c.soon) { this.haptic('light'); this.play('error'); return; }
    if (id === this.here()) { this.haptic('light'); return; }
    this.close();
    this.play('teleport'); this.haptic('heavy');
    this.fx.className = 'go';
    setTimeout(() => { this.onGo(id); }, 380);
    setTimeout(() => { this.fx.className = 'out'; }, 650);
    setTimeout(() => { this.fx.className = ''; }, 1300);
  }
}
