// Inline the icon sprite (assets/icons.svg) once, so icons keep their gradients
// on every phone browser, then use: icon('gift') -> '<svg class="ic"><use href="#i-gift"/></svg>'.
let loaded = null;
export function loadIcons() {
  if (!loaded) {
    loaded = fetch('assets/icons.svg').then((r) => r.text()).then((svg) => {
      const holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      holder.setAttribute('aria-hidden', 'true');
      holder.innerHTML = svg;
      document.body.prepend(holder);
    }).catch(() => {});
  }
  return loaded;
}
export const icon = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
