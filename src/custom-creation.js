import { SKILLS } from './catalog.js';
import { customizationError, defaultCustomization } from './creation-rules.js';

const dyes = [
  ['#766640', 'Bronze'],
  ['#536b49', 'Laurel'],
  ['#4b7284', 'Harbor blue'],
  ['#854b46', 'Madder'],
  ['#756486', 'Heather'],
  ['#aaa083', 'Flax'],
];
const attributeNames = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' };
let styled = false;

export function mountCustomCreation(
  container,
  { template = 'warrior', value, color = dyes[0][0], onApply, onCancel } = {},
) {
  if (!styled) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./custom-creation.css', import.meta.url).href;
    document.head.append(link);
    styled = true;
  }
  const starting = value && !customizationError(value) ? value : defaultCustomization(template);
  container.innerHTML = `<div class="eyebrow">Character creation</div><h2>Choose your training</h2>
    <p>Distribute 65 attribute points and 100 skill points. Your three chosen skills determine the tools in your starting pack.</p>
    <form class="training-form">
      <fieldset><legend>Attributes</legend><div class="creation-attributes">${Object.entries(
        attributeNames,
      )
        .map(
          ([id, name]) =>
            `<label>${name}<input name="${id}" type="number" inputmode="numeric" min="10" max="45" step="1" value="${starting.stats[id]}" required></label>`,
        )
        .join('')}</div>
       <output data-attribute-total></output></fieldset>
      <fieldset><legend>Skills</legend><div class="creation-skills">${Object.entries(starting.skills)
        .map(
          ([selected, points], i) =>
            `<label><span>Skill ${i + 1}</span><select name="skill${i}">${SKILLS.map((s) => `<option ${s === selected ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label><span>Points</span><input aria-label="Points for skill ${i + 1}" name="points${i}" type="number" min="1" max="50" step="1" inputmode="numeric" value="${points}" required></label>`,
        )
        .join('')}</div>
       <output data-skill-total></output></fieldset>
      <fieldset><legend>Tunic dye</legend><div class="dye-set">${dyes.map(([hex, name]) => `<label title="${name}"><input type="radio" name="dye" value="${hex}" aria-label="${name}" ${color === hex ? 'checked' : ''}><span style="--dye:${hex}"></span></label>`).join('')}</div></fieldset>
      <p class="creation-error" role="status"></p>
      <div class="button-row"><button class="gold-button" type="submit">Use this training</button><button class="outline-button" type="button" data-cancel>Cancel</button></div>
    </form>`;
  const form = container.querySelector('form');
  function read() {
    const stats = Object.fromEntries(
      Object.keys(attributeNames).map((id) => [id, form.elements[id].valueAsNumber]),
    );
    const entries = Array.from({ length: 3 }, (_, i) => [
      form.elements['skill' + i].value,
      form.elements['points' + i].valueAsNumber,
    ]);
    return { stats, skills: Object.fromEntries(entries), entries };
  }
  function refresh() {
    const { stats, skills, entries } = read(),
      total = (values) => values.reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
    form.querySelector('[data-attribute-total]').textContent =
      total(Object.values(stats)) + ' / 65 points';
    form.querySelector('[data-skill-total]').textContent =
      total(entries.map(([, n]) => n)) + ' / 100 points';
    const issue = customizationError({ stats, skills });
    form.querySelector('.creation-error').textContent = issue;
    form.querySelector('[type=submit]').disabled = Boolean(issue);
  }
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { stats, skills } = read();
    if (!customizationError({ stats, skills }))
      onApply?.({ stats, skills }, form.elements.dye.value || dyes[0][0]);
  });
  form.querySelector('[data-cancel]').onclick = () => onCancel?.();
  refresh();
}
