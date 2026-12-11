'use strict';

const root = document.documentElement;
const themeButton = document.querySelector('.theme-toggle');
function updateThemeLabel() {
  themeButton.setAttribute('aria-label', root.dataset.theme === 'dark' ? '切换浅色模式' : '切换深色模式');
}
updateThemeLabel();
themeButton.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('notebook-theme', root.dataset.theme); } catch (_) { /* Reading works without storage. */ }
  updateThemeLabel();
});

const menuButton = document.querySelector('.menu-toggle');
const menu = document.querySelector('.main-nav');
menuButton.addEventListener('click', () => {
  const open = menu.classList.toggle('is-open');
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? '收起导航' : '展开导航');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    menu.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', '展开导航');
  }
});

const catalog = document.querySelector('[data-catalog]');
if (catalog) {
  const search = catalog.querySelector('#note-search');
  const status = catalog.querySelector('.search-status');
  const groups = [...catalog.querySelectorAll('.note-group')];
  const cards = [...catalog.querySelectorAll('.note-card')];
  const expanded = new Set();
  let active = 'all';
  let fullText;
  let loading;

  function filterNotes() {
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let total = 0;
    for (const group of groups) {
      const inSection = active === 'all' || active === group.dataset.section;
      const more = group.querySelector('.show-more');
      let count = 0;
      for (const card of group.querySelectorAll('.note-card')) {
        const haystack = card.dataset.search + ' ' + (fullText?.get(card.dataset.noteId) || '');
        const matches = inSection && terms.every(term => haystack.includes(term));
        if (matches) count++;
        card.hidden = !matches || (more && !terms.length && !expanded.has(group) && count > 9);
      }
      group.hidden = !inSection || (terms.length > 0 && count === 0);
      if (more) {
        more.hidden = !inSection || terms.length > 0 || count <= 9;
        more.textContent = expanded.has(group) ? '收起' : `展开其余 ${count - 9} 篇`;
      }
      total += count;
    }
    status.hidden = terms.length === 0;
    status.textContent = `找到 ${total} 篇笔记`;
    catalog.querySelector('.no-results').hidden = total !== 0 || !terms.length;
  }

  async function loadFullText() {
    if (fullText || loading) return;
    loading = true;
    try {
      const response = await fetch('/search.xml');
      if (!response.ok) throw new Error('Search index unavailable');
      const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
      fullText = new Map([...xml.querySelectorAll('entry')].map(entry => {
        const url = entry.querySelector('url')?.textContent || '';
        const id = url.match(/posts\/([^/]+)\.html/)?.[1];
        const content = new DOMParser().parseFromString(entry.querySelector('content')?.textContent || '', 'text/html').body.textContent;
        return [id, content.toLowerCase()];
      }));
      filterNotes();
    } catch (_) { /* Title, category and tag search remain available. */ }
    loading = false;
  }

  search.addEventListener('input', () => { filterNotes(); if (search.value.trim().length > 1) loadFullText(); });
  for (const chip of catalog.querySelectorAll('[data-filter]')) {
    chip.addEventListener('click', () => {
      active = chip.dataset.filter;
      for (const other of catalog.querySelectorAll('[data-filter]')) {
        other.classList.toggle('active', other === chip);
        other.setAttribute('aria-pressed', String(other === chip));
      }
      filterNotes();
    });
  }
  for (const group of groups) {
    group.querySelector('.show-more')?.addEventListener('click', () => {
      if (expanded.has(group)) expanded.delete(group); else expanded.add(group);
      filterNotes();
    });
  }
  catalog.querySelector('.random-note').addEventListener('click', () => {
    const pool = cards.filter(card => !card.closest('.note-group').hidden && !card.hidden);
    const card = pool[Math.floor(Math.random() * pool.length)];
    if (card) location.assign(card.querySelector('.note-title a').href);
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest('input, textarea, [contenteditable]')) {
      event.preventDefault(); search.focus();
    }
  });
  filterNotes();
}

const toc = document.querySelector('.toc-panel');
if (toc) {
  const smallScreen = matchMedia('(max-width: 800px)');
  const setToc = () => { toc.open = !smallScreen.matches; };
  setToc();
  smallScreen.addEventListener('change', setToc);
  const links = [...toc.querySelectorAll('a')];
  const headings = links.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1)))).filter(Boolean);
  const observer = new IntersectionObserver(entries => {
    const entry = entries.find(item => item.isIntersecting);
    if (!entry) return;
    for (const link of links) {
      if (decodeURIComponent(link.hash.slice(1)) === entry.target.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }, {rootMargin: '-95px 0px -65% 0px'});
  for (const heading of headings) observer.observe(heading);
}

for (const table of document.querySelectorAll('.prose table')) {
  if (table.closest('.highlight')) continue;
  const wrapper = document.createElement('div');
  wrapper.className = 'table-scroll';
  wrapper.tabIndex = 0;
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', '表格，可横向滚动');
  table.before(wrapper); wrapper.append(table);
}
for (const block of document.querySelectorAll('.prose figure.highlight, .prose > pre')) {
  if (!navigator.clipboard) continue;
  const codeText = (block.querySelector('td.code pre, code') || block).textContent;
  const button = document.createElement('button');
  button.className = 'copy-code'; button.type = 'button'; button.textContent = '复制';
  button.setAttribute('aria-label', '复制代码');
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(codeText); button.textContent = '已复制'; }
    catch (_) { button.textContent = '未复制'; }
    setTimeout(() => { button.textContent = '复制'; }, 1600);
  });
  block.append(button);
}
const backTop = document.querySelector('.back-top');
window.addEventListener('scroll', () => { backTop.hidden = window.scrollY < 600; }, {passive: true});
backTop.addEventListener('click', () => window.scrollTo({top: 0, behavior: 'smooth'}));
