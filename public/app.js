const listEl = document.getElementById('messageList');
const contentEl = document.getElementById('content');
const nicknameEl = document.getElementById('nickname');
const ipPreviewEl = document.getElementById('ipPreview');
const countEl = document.getElementById('count');
const submitBtn = document.getElementById('submitBtn');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 1800);
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(t) {
  if (!t) return '';
  return String(t).replace('T', ' ').slice(0, 16);
}

async function loadMyIp() {
  try {
    const res = await fetch('./api/myip?v=' + Date.now(), { cache: 'no-store' });
    const data = await res.json();
    if (ipPreviewEl) {
      ipPreviewEl.textContent = (data.province || '未知') + '（自动获取）';
    }
  } catch (e) {
    if (ipPreviewEl) ipPreviewEl.textContent = '未知（自动获取）';
  }
}

async function loadMessages() {
  try {
    const res = await fetch('./api/messages?v=' + Date.now(), { cache: 'no-store' });
    const rows = await res.json();
    if (!rows.length) {
      listEl.innerHTML = '<div class="empty">还没有树洞，来写第一条吧。</div>';
      return;
    }
    listEl.innerHTML = rows.map(row => {
      const nickname = row.nickname || '匿名树洞';
      const province = row.ip || '未知';
      const initial = nickname.trim().slice(0, 1).toUpperCase() || '匿';
      return `
      <article class="message card">
        <div class="message-head">
          <div class="avatar">${escapeHtml(initial)}</div>
          <div class="message-user">
            <div class="nickname">${escapeHtml(nickname)}</div>
            <div class="submeta">
              <span class="ip-tag">IP属地：${escapeHtml(province)}</span>
              <span class="dot">·</span>
              <span>${formatTime(row.created_at)}</span>
            </div>
          </div>
        </div>
        <div class="message-content">${escapeHtml(row.content)}</div>
        <div class="message-foot">
          <button class="like-btn" onclick="likeMessage(${row.id})" type="button">
            👍 <span id="like-${row.id}">${row.likes}</span>
          </button>
        </div>
      </article>`;
    }).join('');
  } catch (e) {
    listEl.innerHTML = '<div class="empty">加载失败，请刷新重试。</div>';
  }
}

window.likeMessage = async function (id) {
  try {
    const res = await fetch(`./api/messages/${id}/like`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '点赞失败');
    const span = document.getElementById(`like-${id}`);
    if (span && typeof data.likes === 'number') span.textContent = data.likes;
  } catch (e) {
    showToast('点赞失败，请稍后重试');
  }
};

contentEl.addEventListener('input', () => {
  countEl.textContent = `${contentEl.value.length} / 500`;
});

submitBtn.addEventListener('click', async () => {
  const nickname = nicknameEl.value.trim() || '匿名树洞';
  const content = contentEl.value.trim();
  if (!content) return showToast('先写点内容吧');

  submitBtn.disabled = true;
  try {
    const res = await fetch('./api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname, content })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '发布失败');
    contentEl.value = '';
    countEl.textContent = '0 / 500';
    showToast('留言成功 ✨');
    await loadMessages();
    await loadMyIp();
  } catch (e) {
    showToast(e.message || '发布失败，请重试');
  } finally {
    submitBtn.disabled = false;
  }
});

loadMyIp();
loadMessages();

