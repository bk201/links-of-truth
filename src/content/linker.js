// Turns matches in a page's text into links and keeps them up to date.
//
// The page's own framework (React on GitHub) may hold references to its text
// nodes, and can crash if one disappears. So a matched text node is never
// removed: it is shortened to the text before the first match, and the links
// and remaining text are inserted after it. If the page later changes or
// removes that node, everything added for it is removed too.
//
// Page code must not see link addresses. GitHub's "Quote reply", for one, turns
// links in a comment into Markdown, which would publish private URLs. So the
// page only gets a <span> with the original text, and the real <a> is in that
// span's closed shadow root, which page scripts cannot read and cloning drops.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  const SKIP = [
    'head', 'a', 'button', 'input', 'textarea', 'select', 'option', 'datalist',
    'script', 'style', 'noscript', 'template', 'iframe', 'object', 'svg', 'math',
    '[contenteditable]:not([contenteditable="false" i])',
    '[role="button"]', '[role="link"]', '[role="textbox"]', '[role="menuitem"]',
    '[role="option"]', '[role="tab"]',
  ].join(',');

  const CHUNK_MS = 8;

  class Linker {
    constructor(compiledRules) {
      this.rules = compiledRules;
      this.records = new WeakMap(); // page text node -> { full, head, added }
      this.ownText = new WeakSet(); // text nodes created here
      this.links = new WeakMap(); // <span> in the page -> <a> in its shadow root
      this.roots = new Set(); // nodes waiting to be scanned
      this.texts = []; // text nodes waiting to be linked
      this.scheduled = false;
      this.observer = new MutationObserver((records) => this.handleMutations(records));
    }

    start(root) {
      this.observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['contenteditable'],
      });
      root.ownerDocument.addEventListener('copy', () => this.hideLinksFromCopy(), true);
      this.enqueue(root);
    }

    enqueue(node) {
      this.roots.add(node);
      if (this.scheduled) return;
      this.scheduled = true;
      requestIdleCallback(() => this.flush(), { timeout: 300 });
    }

    // Runs before the next paint, so outdated links are never shown.
    handleMutations(records) {
      for (const { type, target, addedNodes, removedNodes } of records) {
        if (type === 'characterData') {
          this.unlink(target);
          this.enqueue(target);
        } else if (type === 'attributes') {
          for (const text of textNodesIn(target)) this.unlink(text);
          this.enqueue(target);
        } else {
          for (const node of removedNodes) this.unlink(node);
          for (const node of addedNodes) this.enqueue(node);
        }
      }
      // Page code cannot run in between, so these are only our own changes.
      this.observer.takeRecords();
    }

    /** Removes what was added for a page text node, restoring its text. */
    unlink(node) {
      const record = this.records.get(node);
      if (!record) return;
      this.records.delete(node);
      for (const added of record.added) added.remove();
      // If the page wrote new text to the node, keep that instead.
      if (node.data === record.head) node.data = record.full;
    }

    flush() {
      this.scheduled = false;
      this.handleMutations(this.observer.takeRecords());

      const roots = [...this.roots];
      this.roots.clear();
      for (const root of roots) {
        if (!root.isConnected) continue;
        for (const text of textNodesIn(root)) this.texts.push(text);
      }

      const deadline = performance.now() + CHUNK_MS;
      let done = 0;
      while (done < this.texts.length && performance.now() < deadline) {
        this.linkText(this.texts[done++]);
      }
      this.texts.splice(0, done);
      this.observer.takeRecords(); // our own changes

      if (this.texts.length && !this.scheduled) {
        this.scheduled = true;
        requestIdleCallback(() => this.flush(), { timeout: 300 });
      }
    }

    linkText(node) {
      if (!node.isConnected || this.ownText.has(node) || this.records.has(node)) return;
      // Checked again here because the page may have changed since the scan.
      if (!node.parentElement || node.parentElement.closest(SKIP)) return;

      const full = node.data;
      const matches = LOT.findMatches(full, this.rules);
      if (!matches.length) return;

      const added = [];
      matches.forEach(({ end, text, url }, i) => {
        added.push(this.createLink(text, url) ?? this.createText(text));
        const rest = full.slice(end, matches[i + 1]?.start);
        if (rest) added.push(this.createText(rest));
      });

      const head = full.slice(0, matches[0].start);
      node.after(...added);
      node.data = head;
      this.records.set(node, { full, head, added });
    }

    createText(data) {
      const text = document.createTextNode(data);
      this.ownText.add(text);
      return text;
    }

    createLink(text, url) {
      if (!LOT.isSafeUrl(url)) return null;
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      // Page styles don't reach the shadow root, but custom properties do.
      // This one is GitHub's link color; other sites get the browser default.
      link.style.color = 'var(--fgColor-accent, LinkText)';
      // Set our links apart from the page's own, without shifting any text.
      // Keep in step with "#preview a" in options.css.
      link.style.textDecoration = 'underline dashed';
      link.style.textUnderlineOffset = '0.2em';
      link.style.backgroundColor = 'rgba(130, 80, 223, 0.15)';
      link.style.borderRadius = '3px';
      // No URL here: a copied selection may include this text.
      link.title = 'Added by Links of Truth';
      link.append(document.createElement('slot'));

      const host = document.createElement('span');
      host.dataset.linksOfTruth = '';
      host.append(this.createText(text));
      host.attachShadow({ mode: 'closed' }).append(link);
      this.links.set(host, link);
      return host;
    }

    // The browser itself can still see the addresses when it copies a selection,
    // and GitHub's comment box turns pasted links into Markdown. So they are
    // taken off while the browser copies.
    hideLinksFromCopy() {
      const selection = document.getSelection();
      if (!selection || selection.isCollapsed) return;
      const hidden = [];
      for (const host of document.querySelectorAll('[data-links-of-truth]')) {
        const link = this.links.get(host); // missing if the page cloned the <span>
        if (!link || !selection.containsNode(host, true)) continue;
        hidden.push([link, link.getAttribute('href')]);
        link.removeAttribute('href');
      }
      setTimeout(() => hidden.forEach(([link, href]) => link.setAttribute('href', href)), 0);
    }
  }

  function textNodesIn(root) {
    if (root.nodeType === Node.TEXT_NODE) return [root];
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(SKIP)) {
      // An area that just became editable still has to be searched for links.
      if (root.nodeType !== Node.ELEMENT_NODE || !root.matches('[contenteditable]')) return [];
    }
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      (node) => {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        return node.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
    );
    const found = [];
    while (walker.nextNode()) found.push(walker.currentNode);
    return found;
  }

  LOT.Linker = Linker;
})();
