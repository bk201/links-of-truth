'use strict';
const LOT = globalThis.LinksOfTruth;
const $ = (id) => document.getElementById(id);

const FIELDS = ['name', 'pattern', 'urlTemplate', 'domains'];
const REFRESH = 'Refresh open tabs to apply the change.';

let rules = [];
let editing = null; // null: editor closed; { id: null }: new rule; { id }: existing rule

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function showStatus(message, bad = false) {
  $('status').textContent = message;
  $('status').classList.toggle('bad', bad);
  $('status').hidden = !message;
}

/**
 * Asks for access to a rule's domains. The request must start inside the click
 * handler: Chrome shows the prompt only in response to a user gesture.
 */
function requestAccess(domains) {
  return chrome.permissions
    .request({ origins: domains.map(LOT.toMatchPattern) })
    .catch((e) => {
      console.error('Permission request failed', e);
      return false;
    });
}

// ---- Rule list ----

let renderCount = 0;
async function render() {
  const current = ++renderCount;
  const state = await LOT.loadState();
  const granted = await Promise.all(
    state.rules.map((r) => chrome.permissions.contains({ origins: r.domains.map(LOT.toMatchPattern) }))
  );
  if (current !== renderCount) return; // a newer render is on its way
  rules = state.rules;

  // Rebuilding the list drops keyboard focus, so put it back afterwards.
  const focusKey = document.activeElement?.dataset?.key;
  $('rules').replaceChildren(...rules.map((rule, i) => ruleRow(rule, i, granted[i])));
  if (focusKey) document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus();
  $('empty').hidden = rules.length > 0;
  $('export').disabled = rules.length === 0;
  renderPreview();
}

function ruleRow(rule, index, granted) {
  const button = (label, name, onclick, disabled = false) => {
    const node = el('button', { type: 'button', textContent: label, title: name, onclick, disabled });
    node.setAttribute('aria-label', `${name}: ${rule.name}`);
    node.dataset.key = `${rule.id}:${name}`;
    return node;
  };

  const toggle = el('input', {
    type: 'checkbox',
    checked: rule.enabled,
    title: 'Enabled',
    onchange: () => setEnabled(rule.id, toggle.checked),
  });
  toggle.setAttribute('aria-label', `Enabled: ${rule.name}`);
  toggle.dataset.key = `${rule.id}:enabled`;

  const info = el('div', {},
    el('div', { className: 'name', textContent: rule.enabled ? rule.name : `${rule.name} (disabled)` }),
    el('div', { className: 'detail mono', textContent: `${rule.pattern} → ${rule.urlTemplate}` }),
    el('div', { className: 'detail', textContent: rule.domains.join(', ') })
  );
  if (!granted) {
    info.append(el('div', { className: 'needs' }, 'Needs permission',
      button('Grant access', 'Grant access', () => retryAccess(rule))));
  }

  return el('li', { className: 'rule' }, toggle, info,
    el('div', { className: 'actions' },
      button('↑', 'Move up', () => move(rule.id, -1), index === 0),
      button('↓', 'Move down', () => move(rule.id, 1), index === rules.length - 1),
      button('Edit', 'Edit', () => openEditor(rule)),
      button('Delete', 'Delete', () => remove(rule))));
}

async function setEnabled(id, enabled) {
  await LOT.updateRules((all) => all.map((r) => (r.id === id ? { ...r, enabled } : r)));
  showStatus(`Rule ${enabled ? 'enabled' : 'disabled'}. ${REFRESH}`);
}

async function move(id, offset) {
  await LOT.updateRules((all) => {
    const from = all.findIndex((r) => r.id === id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= all.length) return all;
    const next = [...all];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
  });
  showStatus(`Order changed. ${REFRESH}`);
}

async function remove(rule) {
  if (!confirm(`Delete the rule "${rule.name}"?`)) return;
  if (editing?.id === rule.id) closeEditor();
  await LOT.updateRules((all) => all.filter((r) => r.id !== rule.id));
  showStatus(`Rule deleted. ${REFRESH}`);
}

async function retryAccess(rule) {
  const granted = await requestAccess(rule.domains);
  if (granted) showStatus(`Access granted. ${REFRESH}`);
  else showStatus(`Access was not granted, so "${rule.name}" is not running on all of its domains.`, true);
  render();
}

// ---- Editor ----

function openEditor(rule) {
  editing = { id: rule?.id ?? null };
  $('editor-heading').textContent = rule ? 'Edit rule' : 'Add rule';
  $('name').value = rule?.name ?? '';
  $('pattern').value = rule?.pattern ?? '';
  $('urlTemplate').value = rule?.urlTemplate ?? '';
  $('domains').value = rule?.domains.join('\n') ?? '';
  showErrors({});
  showStatus('');
  $('editor').hidden = false;
  $('name').focus();
  renderPreview();
}

function closeEditor() {
  editing = null;
  $('editor').hidden = true;
  renderPreview();
}

function readEditor() {
  return {
    name: $('name').value,
    pattern: $('pattern').value,
    urlTemplate: $('urlTemplate').value,
    domains: $('domains').value.split(/[\s,]+/).filter(Boolean),
    enabled: rules.find((r) => r.id === editing.id)?.enabled ?? true,
  };
}

function showErrors(errors) {
  for (const field of FIELDS) {
    $(`${field}-error`).textContent = errors[field] ?? '';
    $(field).setAttribute('aria-invalid', String(Boolean(errors[field])));
  }
}

$('editor').addEventListener('submit', async (event) => {
  event.preventDefault();
  const result = LOT.validateRule(readEditor());
  showErrors(result.errors ?? {});
  if (!result.ok) {
    $(FIELDS.find((f) => result.errors[f]) ?? 'name').focus();
    return;
  }

  // Nothing may be awaited before this call. The rule is stored without
  // waiting for the answer, so it is kept whatever the user decides.
  const access = requestAccess(result.rule.domains);
  const id = editing.id ?? crypto.randomUUID();
  const saved = { id, ...result.rule };
  closeEditor();
  await LOT.updateRules((all) =>
    all.some((r) => r.id === id) ? all.map((r) => (r.id === id ? saved : r)) : [...all, saved]
  );

  if (await access) showStatus(`Rule saved. ${REFRESH}`);
  else showStatus('Rule saved, but it needs permission to run. Use "Grant access" to try again.', true);
  render();
});

$('add').addEventListener('click', () => openEditor(null));
$('cancel').addEventListener('click', closeEditor);
$('editor').addEventListener('input', renderPreview);

// ---- Skipped pages ----

function showSkippedPages(pages) {
  $('skip').value = pages.join('\n');
}

$('skip-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const results = $('skip').value.split(/\s+/).filter(Boolean).map(LOT.parsePage);
  const errors = results.filter((r) => !r.ok).map((r) => r.error);
  $('skip-error').textContent = errors.join(' ');
  $('skip').setAttribute('aria-invalid', String(errors.length > 0));
  if (errors.length) {
    $('skip').focus();
    return;
  }
  const pages = [...new Set(results.map((r) => r.page))];
  await LOT.setSkippedPages(pages);
  showSkippedPages(pages);
  showStatus(`Skipped pages saved. ${REFRESH}`);
});

// ---- Preview ----

function renderPreview() {
  let list = rules.filter((r) => r.enabled || r.id === editing?.id);
  let note = 'Uses all enabled rules and ignores domains.';
  if (editing) {
    // The draft takes its place in the order; its domains don't matter here.
    const draft = { ...readEditor(), name: 'draft', domains: ['example.com'] };
    list = editing.id ? list.map((r) => (r.id === editing.id ? draft : r)) : [...list, draft];
    note = LOT.validateRule(draft).ok
      ? 'Uses the rule being edited and all enabled rules, and ignores domains.'
      : 'The rule being edited is incomplete or invalid, so it is not included.';
  }
  $('preview-note').textContent = note;

  const text = $('sample').value;
  const matches = LOT.findMatches(text, LOT.compileRules(list));
  const parts = [];
  let position = 0;
  for (const match of matches) {
    parts.push(text.slice(position, match.start));
    parts.push(el('a', {
      href: match.url, target: '_blank', rel: 'noopener noreferrer', textContent: match.text,
    }));
    position = match.end;
  }
  parts.push(text.slice(position));
  $('preview').replaceChildren(...parts);
  $('preview-urls').replaceChildren(
    ...matches.map((m) => el('li', { textContent: `${m.text} → ${m.url}` }))
  );
}

$('sample').addEventListener('input', renderPreview);

// ---- Import and export ----

$('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([LOT.exportRules(rules)], { type: 'application/json' }));
  el('a', { href: url, download: 'links-of-truth-rules.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('import').addEventListener('click', () => $('import-file').click());

$('import-file').addEventListener('change', async () => {
  const [file] = $('import-file').files;
  if (!file) return;
  const text = await file.text();
  $('import-file').value = ''; // allow choosing the same file again

  let result;
  await LOT.updateRules((all) => {
    result = LOT.parseImport(text, all);
    if (!result.ok) return all;
    return [...all, ...result.rules.map((rule) => ({ id: crypto.randomUUID(), ...rule }))];
  });
  if (!result.ok) {
    showStatus(['Nothing was imported.', ...result.errors].join('\n'), true);
    return;
  }
  const skipped = result.skipped ? ` Skipped ${result.skipped} duplicate(s).` : '';
  showStatus(`Imported ${result.rules.length} rule(s).${skipped} Grant access where needed, then refresh open tabs.`);
});

chrome.storage.onChanged.addListener(render);
chrome.permissions.onAdded.addListener(render);
chrome.permissions.onRemoved.addListener(render);
render();
LOT.loadState().then((state) => showSkippedPages(state.skippedPages));
