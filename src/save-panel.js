import { activeSession } from './prism-identity.js';
import { createBackup, openBackup, MAX_FILE_BYTES } from './backups.js';

export function mountSavePanel(container, game, identity) {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  container.innerHTML = `<h2>Character backups</h2>
    <p>Carry your character, backpack, bank, home and journal to another browser linked to this Prism ID.</p>
    <h3>Download a character</h3>
    <label>Character <select data-character aria-label="Character to back up"></select></label>
    <button type="button" class="outline-button" data-download>Download backup</button>
    <h3>Restore a character</h3>
    <label>Character backup <input data-file type="file" accept=".verdant,.json,application/json"></label>
    <p data-preview hidden></p><button type="button" class="outline-button" data-confirm hidden></button>
    <p data-status role="status" aria-live="polite"></p>`;
  const el = (name) => container.querySelector(`[data-${name}]`);
  const select = el('character'),
    download = el('download'),
    file = el('file'),
    confirm = el('confirm'),
    preview = el('preview'),
    status = el('status');
  let pending,
    busy = false;

  function populate(selected) {
    select.replaceChildren();
    const roster = game.listCharacters();
    for (const person of roster) select.add(new Option(person.name, person.id));
    if (selected && roster.some((p) => p.id === selected)) select.value = selected;
    if (!roster.length) select.add(new Option('No characters on this device', ''));
    select.disabled = download.disabled = !roster.length || !identity;
  }
  function clearPreview() {
    pending = null;
    confirm.hidden = preview.hidden = true;
    preview.textContent = '';
  }
  function run(work) {
    return async () => {
      if (busy) return;
      busy = true;
      file.disabled = download.disabled = confirm.disabled = true;
      status.textContent = '';
      try {
        await work();
      } catch (e) {
        status.textContent = e.message || 'The backup operation could not finish.';
      } finally {
        busy = false;
        file.disabled = !identity;
        confirm.disabled = false;
        download.disabled = !select.value || !identity;
      }
    };
  }
  async function member() {
    const session = await activeSession();
    if (!session || session.prism !== identity)
      throw new Error('Select the same Prism ID in this browser and reopen Character backups.');
    return session;
  }
  populate(game.lastCharacter());
  file.disabled = !identity;
  if (!identity) status.textContent = 'Create or link a Prism ID to use character backups.';
  download.addEventListener(
    'click',
    run(async () => {
      const session = await member();
      const record = game.backupRecord(identity, select.value);
      const archive = await createBackup(session, record);
      if (controller.signal.aborted) return;
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([archive], { type: 'application/json' }));
      a.href = url;
      a.download = `greyhaven-${record.c.name.replace(/[^\p{Letter}\p{Number}_-]+/gu, '-') || 'character'}.verdant`;
      container.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = `Prepared an encrypted backup for ${record.c.name}.`;
    }),
    options,
  );
  file.addEventListener(
    'change',
    run(async () => {
      clearPreview();
      const chosen = file.files?.[0];
      file.value = '';
      if (!chosen) return;
      if (chosen.size > MAX_FILE_BYTES) throw new Error('Choose a backup smaller than 4 MiB.');
      const opened = await openBackup(await member(), await chosen.text());
      if (controller.signal.aborted) return;
      const { expected, previousName } = game.previewRestore(identity, opened.record);
      pending = { ...opened, expected, replace: Boolean(previousName) };
      const name = opened.record.c.name,
        date = new Date(opened.at).toLocaleString();
      preview.textContent = previousName
        ? `The backup for ${name} from ${date} will replace this device’s saved progress for ${previousName}.`
        : `Restore ${name} from ${date} into a new character slot on this device.`;
      confirm.textContent = previousName ? `Replace ${previousName}` : `Restore ${name}`;
      confirm.hidden = preview.hidden = false;
    }),
    options,
  );
  confirm.addEventListener(
    'click',
    run(async () => {
      if (!pending) return;
      await member();
      if (controller.signal.aborted) return;
      const result = await game.restoreRecord(identity, pending.record, pending);
      clearPreview();
      populate(result.id);
      status.textContent = `${result.name} is saved on this device. Select the character in the Character Hall to play.`;
      container.dispatchEvent(
        new CustomEvent('shard-restored', { bubbles: true, detail: { id: result.id } }),
      );
    }),
    options,
  );
  return () => {
    controller.abort();
    clearPreview();
  };
}
