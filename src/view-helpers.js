export const icon = (id, extra = '') =>
  `<svg class="icon ${extra}" aria-hidden="true"><use href="./assets/ui/glyphs.svg#${id}"></use></svg>`;
export const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const paths = {
  warrior: { name: 'Warrior', specialty: 'Swordsmanship', color: 'copper' },
  ranger: { name: 'Ranger', specialty: 'Archery', color: 'sage' },
  mage: { name: 'Mage', specialty: 'Magery', color: 'blue' },
};
export const chapters = [
  {
    id: 'combat',
    title: 'Arms & sorcery',
    desc: 'Combat, spells, and survival',
    image: 'arts-of-war',
    icon: 'swords',
  },
  {
    id: 'craft',
    title: 'Trade & craft',
    desc: 'Resources, tools, and trade',
    image: 'tradecraft',
    icon: 'hammer',
  },
  {
    id: 'travel',
    title: 'World & travel',
    desc: 'Exploration and life in Greyhaven',
    image: 'exploration',
    icon: 'compass',
  },
];
