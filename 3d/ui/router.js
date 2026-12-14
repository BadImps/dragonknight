// Minimal screen router: one screen visible at a time inside the menu root.
const screens = new Map();
let current = null;

export const Router = {
  register(name, element) {
    screens.set(name, element);
    element.classList.add('screen');
    element.classList.add('hidden');
    document.getElementById('main-menu-app').appendChild(element);
  },
  show(name) {
    if (!screens.has(name)) throw new Error('Unknown screen: ' + name);
    if (current) {
      current.classList.add('hidden');
      current.dispatchEvent(new CustomEvent('screenleave'));
    }
    current = screens.get(name);
    current.classList.remove('hidden');
    current.dispatchEvent(new CustomEvent('screenenter'));
  },
  get current() { return current; },
};
