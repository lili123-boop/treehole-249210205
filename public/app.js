const listEl = document.getElementById('messageList');
const contentEl = document.getElementById('content');
const countEl = document.getElementById('count');
const submitBtn = document.getElementById('submitBtn');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 1800);
}
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function formatTime(t) {
  if (!t) return '';
  return String(t).replace('T', ' ').slice(0, 16);
}
async function loadMessages() {
  try {
    const res = await fetch('./api/messages');
    const rows = await res.json();
    if (!rows.length) {
      listEl.innerHTML = '<div class="empty">还没有树洞，来写第一条吧。</div>';
      return;
    }
    listEl.innerHTML = rows.map(row => `
      <article class="message">
        <div class="message-content">${escapeHtml(row.content)}</div>
        <div class="message-meta">
          <span>${formatTime(row.created_at)}</span>
          <button class="like-btn" onclick="likeMessage(${row.id})">
            👍 <span id="like-${row.id}">${row.likes}</span>
          </button>
        </div>
      </article>
    `).join('');
  } catch (e) {
    listEl.innerHTML = '<div class="empty">加载失败，请刷新重试。</div>';
  }
}
window.likeMessage = async function (id) {
  try {
    const res = await fetch(`./api/messages/${id}/like`, { method: 'POST' });
    const data = await res.json();
    const span = document.getElementById(`like-${id}`);
    if (span && typeof data.likes === 'number') span.textContent = data.likes;
  } catch (e) { showToast('点赞失败'); }
};
contentEl.addEventListener('input', () => {
  countEl.textContent = `${contentEl.value.length} / 500`;
});
submitBtn.addEventListener('click', async () => {
  const content = contentEl.value.trim();
  if (!content) return showToast('先写点内容吧');
  submitBtn.disabled = true;
  try {
    const res = await fetch('./api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    if (!res.ok) throw new Error('发布失败');
    contentEl.value = '';
    countEl.textContent = '0 / 500';
    showToast('发布成功');
    await loadMessages();
  } catch (e) { showToast('发布失败，请重试'); }
  finally { submitBtn.disabled = false; }
});
loadMessages();
