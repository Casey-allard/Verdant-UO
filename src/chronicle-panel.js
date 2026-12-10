import { CHUNK_SIZE, getRegion } from './map.js';
import { isKappa } from '../vendor/stitch/src/prism-id.js';

function make(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function districtName(key) {
  const [x, y] = key.split(',').map(Number);
  return Number.isInteger(x) && Number.isInteger(y)
    ? getRegion((x + 0.5) * CHUNK_SIZE, (y + 0.5) * CHUNK_SIZE) + ' · ' + key
    : key;
}
export function mountChronicle(root, session) {
  let previous = null;
  function render() {
    const invitation = new URL(location.href).searchParams.get('steward');
    const realm = session?.getRealm() || {
      steward: isKappa(invitation) ? invitation : null,
      available: false,
    };
    const record = session?.getChronicle();
    const marker = JSON.stringify([realm, record]);
    if (marker === previous) return;
    previous = marker;
    root.replaceChildren();
    if (!realm?.steward) {
      root.append(
        make(
          'p',
          'The public shard keeps its world with the current travellers. A persistent realm records harvests, district contributions and cleared dungeons on its steward’s machine.',
        ),
      );
      const link = make('a', 'Run a persistent realm');
      link.href = 'https://github.com/Casey-allard/Verdant-UO/blob/main/docs/steward.md';
      link.target = '_blank';
      link.rel = 'noopener';
      const label = make('label', 'Realm invitation or steward ID');
      const input = document.createElement('input');
      input.required = true;
      input.maxLength = 2048;
      label.append(input);
      const form = document.createElement('form');
      const submit = make('button', 'Enter persistent realm');
      submit.className = 'action-btn';
      const outcome = make('p', '');
      outcome.setAttribute('role', 'status');
      form.append(label, submit);
      form.onsubmit = (event) => {
        event.preventDefault();
        let id = input.value.trim();
        if (!isKappa(id)) {
          try {
            id = new URL(id).searchParams.get('steward');
          } catch {
            id = null;
          }
        }
        if (!isKappa(id)) {
          outcome.textContent = 'Enter the signed steward’s full Prism ID or Pages invitation.';
          return;
        }
        const target = new URL(location.href);
        target.searchParams.set('steward', id);
        location.assign(target);
      };
      root.append(form, outcome, link);
      return;
    }
    root.append(
      make(
        'p',
        realm.available
          ? 'The pinned realm steward is online.'
          : session
            ? 'The pinned steward is offline. The last received record is shown.'
            : 'Join the shared shard to connect to this steward.',
      ),
    );
    const leave = make('a', 'Enter the public shard');
    const publicUrl = new URL(location.href);
    publicUrl.searchParams.delete('steward');
    leave.href = publicUrl;
    root.append(leave);
    if (!record) {
      root.append(make('p', 'Waiting for the realm archive.'));
      return;
    }
    root.append(
      make(
        'p',
        record.harvests +
          ' successful harvests · ' +
          record.clears +
          ' encounter victories · archive revision ' +
          record.revision,
      ),
    );
    const districts = Object.entries(record.districts || {})
      .sort((a, b) => b[1].actions - a[1].actions)
      .slice(0, 8);
    if (districts.length) {
      root.append(make('h3', 'District contributions'));
      const list = make('ul', '');
      for (const [key, stats] of districts)
        list.append(
          make(
            'li',
            districtName(key) + ' · ' + stats.actions + ' contributions, ' + stats.clears + ' clears',
          ),
        );
      root.append(list);
    }
    if (record.honors?.length) {
      root.append(make('h3', 'Recent victories'));
      const list = make('ul', '');
      for (const honor of record.honors.slice(0, 8))
        list.append(
          make(
            'li',
            honor.name + ' · ' + honor.id.replaceAll('-', ' ') + ' · ' + districtName(honor.region),
          ),
        );
      root.append(list);
    }
  }
  render();
  const timer = setInterval(render, 1200);
  return () => clearInterval(timer);
}
