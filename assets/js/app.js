/* ============================================================
   生活常识手册 · 前端交互
   数据经相对路径 fetch；写操作需服务端中转（此处为演示交互）
   ============================================================ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const PALETTE = ['#7c83e8', '#6fc4d8', '#a78be8', '#e8a0b8', '#7fc9a0', '#e0b26a', '#8fa0e8', '#d091c8'];
const state = {
  tips: [],
  categories: [],
  activeCategory: null,
  selectedCats: new Set(),
  filterOn: false,
};

/* ---------- 工具 ---------- */
function catColor(cat) {
  const i = state.categories.indexOf(cat);
  return PALETTE[(i < 0 ? 0 : i) % PALETTE.length];
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- 数据加载 ---------- */
async function loadJson(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return await res.json();
}

async function init() {
  try {
    const tips = await loadJson('data/tips.json');
    state.tips = Array.isArray(tips) ? tips : [];
    // 分类按条目首次出现顺序聚合
    state.categories = [];
    state.tips.forEach((t) => { if (t.category && !state.categories.includes(t.category)) state.categories.push(t.category); });
    renderAll();
  } catch (e) {
    console.error(e);
    toast('数据加载失败，请通过本地服务打开页面');
    $('#contentSub').textContent = '数据加载失败';
    $('#sidebarCount').textContent = '加载失败';
  }
}

/* ---------- 渲染：目录 ---------- */
function renderCatalog() {
  const nav = $('#navSearch').value.trim().toLowerCase();
  const box = $('#catalog');
  box.innerHTML = '';

  const groups = state.categories.map((cat) => ({
    cat,
    items: state.tips.filter((t) => t.category === cat),
  }));

  const visible = groups
    .map((g) => ({
      ...g,
      items: nav ? g.items.filter((t) => (t.title + t.content).toLowerCase().includes(nav)) : g.items,
    }))
    .filter((g) => g.items.length);

  if (!visible.length) {
    box.innerHTML = '<div class="admin-empty">无匹配条目</div>';
    return;
  }

  visible.forEach((g, idx) => {
    const group = document.createElement('div');
    group.className = 'cat-group';
    const active = state.activeCategory === g.cat;
    const open = nav ? true : active;
    group.innerHTML = `
      <button class="cat-item ${active ? 'active' : ''}" data-cat="${escapeHtml(g.cat)}">
        <svg class="cat-caret ${open ? 'open' : ''}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>${escapeHtml(g.cat)}</span>
        <span class="cat-badge">${g.items.length}</span>
      </button>
      <div class="cat-children ${open ? 'open' : ''}">
        ${g.items.map((t) => `<button class="child-item" data-id="${t.id}" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</button>`).join('')}
      </div>`;
    box.appendChild(group);
  });

  box.querySelectorAll('.cat-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.cat;
      state.activeCategory = state.activeCategory === cat ? null : cat;
      $('#searchInput').value = '';
      renderCatalog();
      renderCards();
    });
  });
  box.querySelectorAll('.child-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = document.getElementById(`card-${btn.dataset.id}`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else { state.activeCategory = null; $('#searchInput').value = ''; renderAll(); setTimeout(() => document.getElementById(`card-${btn.dataset.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }
      closeDrawer();
    });
  });
}

/* ---------- 渲染：卡片 ---------- */
function renderCards() {
  const q = $('#searchInput').value.trim().toLowerCase();
  const box = $('#cards');
  let list = state.tips;

  if (state.activeCategory) list = list.filter((t) => t.category === state.activeCategory);
  if (state.filterOn && state.selectedCats.size) list = list.filter((t) => state.selectedCats.has(t.category));
  if (q) list = list.filter((t) => (t.title + ' ' + t.content).toLowerCase().includes(q));

  // 标题
  $('#contentTitle').textContent = state.activeCategory || (state.filterOn && state.selectedCats.size === 1 ? [...state.selectedCats][0] : '全部常识');
  $('#contentSub').textContent = `共 ${list.length} 条 · 按分类整理`;
  $('#clearSearch').hidden = !q;

  if (!list.length) {
    box.innerHTML = '';
    $('#emptyState').hidden = false;
    return;
  }
  $('#emptyState').hidden = true;

  box.innerHTML = list.map((t, i) => {
    const c = catColor(t.category);
    return `
      <article class="card glass" id="card-${t.id}" style="--card-accent:${c};--card-accent-2:${PALETTE[(PALETTE.indexOf(c) + 1) % PALETTE.length]};animation-delay:${Math.min(i * 40, 400)}ms">
        <div class="card-top">
          <h3 class="card-title">${escapeHtml(t.title)}</h3>
          <span class="card-tag">${escapeHtml(t.category)}</span>
        </div>
        <p class="card-content">${escapeHtml(t.content)}</p>
        <span class="card-idx">#${String(t.id).slice(-6)}</span>
      </article>`;
  }).join('');
}

/* ---------- 渲染：筛选分类 ---------- */
function renderFilterChips() {
  const box = $('#filterChips');
  box.innerHTML = state.categories.map((cat) => `
    <button class="chip ${state.selectedCats.has(cat) ? 'on' : ''}" data-cat="${escapeHtml(cat)}" style="--chip-color:${catColor(cat)}">
      <span class="chip-dot"></span>${escapeHtml(cat)}
    </button>`).join('');
  box.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const cat = chip.dataset.cat;
      if (state.selectedCats.has(cat)) state.selectedCats.delete(cat);
      else state.selectedCats.add(cat);
      renderFilterChips();
      renderCards();
    });
  });
}

function renderAll() {
  renderCatalog();
  renderCards();
  renderFilterChips();
  $('#sidebarCount').textContent = `${state.tips.length} 条常识 · ${state.categories.length} 个分类`;
}

/* ---------- 抽屉 ---------- */
function openDrawer() { $('#sidebar').classList.add('open'); $('#drawerMask').classList.add('show'); }
function closeDrawer() { $('#sidebar').classList.remove('open'); $('#drawerMask').classList.remove('show'); }

/* ---------- 事件绑定 ---------- */
function bindEvents() {
  $('#menuBtn').addEventListener('click', openDrawer);
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#drawerMask').addEventListener('click', closeDrawer);

  $('#searchInput').addEventListener('input', renderCards);
  $('#clearSearch').addEventListener('click', () => { $('#searchInput').value = ''; renderCards(); $('#searchInput').focus(); });
  $('#navSearch').addEventListener('input', renderCatalog);

  $('#filterToggle').addEventListener('click', (e) => {
    state.filterOn = !state.filterOn;
    const btn = e.currentTarget;
    btn.classList.toggle('on', state.filterOn);
    btn.setAttribute('aria-expanded', String(state.filterOn));
    $('#filterPanel').hidden = !state.filterOn;
    if (state.filterOn && !state.selectedCats.size) state.categories.forEach((c) => state.selectedCats.add(c));
    renderFilterChips();
    renderCards();
  });

  $('#selectAllCats').addEventListener('click', () => {
    if (state.selectedCats.size === state.categories.length) state.selectedCats.clear();
    else state.categories.forEach((c) => state.selectedCats.add(c));
    renderFilterChips();
    renderCards();
  });

  // 提交入口：纯跳转飞书表单（HTML 里已是 <a>，这里仅用配置覆盖 href，便于日后换地址）
  const submitBtn = $('#submitBtn');
  if (submitBtn && window.FORM_URL) submitBtn.href = window.FORM_URL;

  // 删除入口：配了链接才显示，未配置时保持隐藏，避免死链
  const deleteBtn = $('#deleteBtn');
  if (deleteBtn && window.DELETE_FORM_URL) {
    deleteBtn.href = window.DELETE_FORM_URL;
    deleteBtn.hidden = false;
  }
}

document.addEventListener('DOMContentLoaded', () => { bindEvents(); init(); });
