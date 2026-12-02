/* ============================================================
   生活常识手册 · 前端交互
   数据经相对路径 fetch；写操作需服务端中转（此处为演示交互）
   ============================================================ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const PALETTE = ['#7c83e8', '#6fc4d8', '#a78be8', '#e8a0b8', '#7fc9a0', '#e0b26a', '#8fa0e8', '#d091c8'];
const state = {
  tips: [],
  pending: [],
  trash: [],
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
    const [tips, pending, trash] = await Promise.all([
      loadJson('data/tips.json'),
      loadJson('data/pending.json'),
      loadJson('data/trash.json'),
    ]);
    state.tips = Array.isArray(tips) ? tips : [];
    state.pending = Array.isArray(pending) ? pending : [];
    state.trash = Array.isArray(trash) ? trash : [];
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
  $('#tabPendingCount').textContent = state.pending.length;
  $('#tabTrashCount').textContent = state.trash.length;
}

/* ---------- 抽屉 ---------- */
function openDrawer() { $('#sidebar').classList.add('open'); $('#drawerMask').classList.add('show'); }
function closeDrawer() { $('#sidebar').classList.remove('open'); $('#drawerMask').classList.remove('show'); }

/* ---------- 管理面板 ---------- */
function renderAdminList(tab) {
  const box = $('#adminList');
  const list = tab === 'pending' ? state.pending : state.trash;
  if (!list.length) {
    box.innerHTML = `<div class="admin-empty">${tab === 'pending' ? '暂无待处理内容' : '回收站为空'}</div>`;
    return;
  }
  box.innerHTML = list.map((it) => {
    if (tab === 'pending') {
      return `<div class="admin-item">
        <p>${escapeHtml(it.raw)}</p>
        <div class="meta">${escapeHtml(it.submittedAt || '')} · ID ${it.id}</div>
        <div class="row">
          <button class="mini-btn primary" data-act="process" data-id="${it.id}">整理入库</button>
          <button class="mini-btn danger" data-act="drop-pending" data-id="${it.id}">丢弃</button>
        </div>
      </div>`;
    }
    return `<div class="admin-item">
      <p><strong>${escapeHtml(it.title)}</strong> · ${escapeHtml(it.category)}</p>
      <p>${escapeHtml(it.content)}</p>
      <div class="meta">删除于 ${escapeHtml(it.deletedAt || '')}</div>
      <div class="row">
        <button class="mini-btn primary" data-act="restore" data-id="${it.id}">恢复</button>
      </div>
    </div>`;
  }).join('');

  box.querySelectorAll('.mini-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const act = btn.dataset.act;
      if (act === 'process') {
        state.pending = state.pending.filter((i) => i.id !== id);
        toast('已标记处理（演示）：正式入库需经每日整理流程');
      } else if (act === 'drop-pending') {
        state.pending = state.pending.filter((i) => i.id !== id);
        toast('已丢弃该待处理条目（演示）');
      } else if (act === 'restore') {
        const item = state.trash.find((i) => i.id === id);
        if (item) {
          const { deletedAt, ...tip } = item;
          state.tips.push(tip);
          state.trash = state.trash.filter((i) => i.id !== id);
          if (!state.categories.includes(tip.category)) state.categories.push(tip.category);
          toast('已恢复到正式库（演示）');
        }
      }
      renderAll();
      renderAdminList($('.tab.active').dataset.tab);
    });
  });
}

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

  // 提交：生成预填的 GitHub Issue 链接，访客在 GitHub 提交（国内可访问，无需中转服务）
  const input = $('#submitInput');
  input.addEventListener('input', () => { $('#charCount').textContent = `${input.value.length} / 500`; });
  $('#submitBtn').addEventListener('click', () => {
    const raw = input.value.trim();
    if (!raw) { toast('请输入内容'); input.focus(); return; }

    // 标题取前 15 字，正文保留原始文本
    const title = '提交：' + (raw.length > 13 ? raw.slice(0, 13) + '…' : raw);
    const body = '## 原始内容\n\n' + raw + '\n\n---\n\n> 本条由网页提交入口生成，由 WorkBuddy 定时整理入库。';
    const repo = window.ISSUE_REPO || 'Hcl321123/life-tips';
    const url = `https://github.com/${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;

    // 复制到剪贴板（若浏览器允许），并打开 GitHub 提交页
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).catch(() => {});
    }
    window.open(url, '_blank', 'noopener');
    input.value = '';
    $('#charCount').textContent = '0 / 500';
    toast('已打开 GitHub 提交页，请点 Submit 完成提交');
  });

  // 管理弹窗
  const mask = $('#adminMask');
  $('#adminEntry').addEventListener('click', () => { mask.hidden = false; $('#adminPwd').focus(); });
  const closeAdmin = () => { mask.hidden = true; $('#adminLogin').hidden = false; $('#adminPanel').hidden = true; $('#adminPwd').value = ''; $('#adminLoginMsg').textContent = ''; };
  $('#adminClose').addEventListener('click', closeAdmin);
  mask.addEventListener('click', (e) => { if (e.target === mask) closeAdmin(); });

  $('#adminLoginBtn').addEventListener('click', () => {
    if (!$('#adminPwd').value.trim()) {
      const m = $('#adminLoginMsg'); m.textContent = '请输入密码'; m.classList.add('error'); return;
    }
    // 静态演示版不做真实校验；凭证校验应由服务端完成
    $('#adminLogin').hidden = true;
    $('#adminPanel').hidden = false;
    renderAdminList($('.tab.active').dataset.tab);
    toast('已进入管理面板（演示）');
  });

  $$('.tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    renderAdminList(tab.dataset.tab);
  }));
}

document.addEventListener('DOMContentLoaded', () => { bindEvents(); init(); });
