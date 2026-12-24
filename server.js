const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const app = express();
const STUDENT_ID = '249210209';
const PORT = process.env.APP_PORT || process.env.PORT || 8000;

app.set('trust proxy', true);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

const rawDb = new DatabaseSync(path.join(__dirname, 'treehole.db'));
rawDb.exec(`
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT NOT NULL DEFAULT '匿名树洞',
  content TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '未知',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  likes INTEGER NOT NULL DEFAULT 0
)
`);

const cols = rawDb.prepare('PRAGMA table_info(messages)').all().map(c => c.name);
if (!cols.includes('nickname')) rawDb.exec("ALTER TABLE messages ADD COLUMN nickname TEXT NOT NULL DEFAULT '匿名树洞'");
if (!cols.includes('ip')) rawDb.exec("ALTER TABLE messages ADD COLUMN ip TEXT NOT NULL DEFAULT '未知'");
if (!cols.includes('likes')) rawDb.exec("ALTER TABLE messages ADD COLUMN likes INTEGER NOT NULL DEFAULT 0");

const db = {
  run(sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const info = rawDb.prepare(sql).run(...params);
      if (cb) cb.call({ lastID: Number(info.lastInsertRowid) }, null);
      return info;
    } catch (err) { if (cb) cb(err); else throw err; }
  },
  all(sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const rows = rawDb.prepare(sql).all(...params);
      if (cb) cb(null, rows);
      return rows;
    } catch (err) { if (cb) cb(err); }
  },
  get(sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const row = rawDb.prepare(sql).get(...params);
      if (cb) cb(null, row);
      return row;
    } catch (err) { if (cb) cb(err); }
  }
};

function cleanIp(ip) {
  if (!ip) return '';
  let s = String(ip).trim();
  if (s.startsWith('::ffff:')) s = s.slice(7);
  if (s === '::1') s = '127.0.0.1';
  return s;
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = cleanIp(xff.split(',')[0].trim());
    if (first) return first;
  }
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf.trim()) {
    const cleaned = cleanIp(cf);
    if (cleaned) return cleaned;
  }
  const real = req.headers['x-real-ip'];
  if (typeof real === 'string' && real.trim()) {
    const cleaned = cleanIp(real);
    if (cleaned) return cleaned;
  }
  return cleanIp((req.socket && req.socket.remoteAddress) || req.ip || '127.0.0.1') || '127.0.0.1';
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (/^169\.254\./.test(ip)) return true;
  if (/^(fc|fd|fe80)/i.test(ip)) return true;
  return false;
}

function normalizeProvince(raw) {
  if (!raw) return '';
  let s = String(raw).trim();
  if (!s) return '';
  if (/本地|内网|局域网|未知|保留|private/i.test(s)) return '本地';

  s = s.split(/[·\-\s,，]/)[0].trim();

  const special = {
    '内蒙古自治区': '内蒙古',
    '广西壮族自治区': '广西',
    '西藏自治区': '西藏',
    '宁夏回族自治区': '宁夏',
    '新疆维吾尔自治区': '新疆',
    '香港特别行政区': '香港',
    '澳门特别行政区': '澳门',
    '台湾省': '台湾'
  };
  if (special[s]) return special[s];

  const provinces = [
    '北京','天津','上海','重庆','河北','山西','辽宁','吉林','黑龙江',
    '江苏','浙江','安徽','福建','江西','山东','河南','湖北','湖南',
    '广东','海南','四川','贵州','云南','陕西','甘肃','青海','台湾',
    '内蒙古','广西','西藏','宁夏','新疆','香港','澳门'
  ];
  for (const p of provinces) {
    if (s.includes(p)) return p;
  }

  s = s.replace(/省|市|自治区|特别行政区/g, '');
  if (!s || s === '中国') return '';
  return s;
}

const provinceCache = new Map();

async function resolveProvince(ip) {
  const cleaned = cleanIp(ip) || '127.0.0.1';
  if (isPrivateIp(cleaned)) return '本地';
  if (provinceCache.has(cleaned)) return provinceCache.get(cleaned);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://ip9.com.cn/get?ip=${encodeURIComponent(cleaned)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const p = normalizeProvince(data && data.data && (data.data.prov || data.data.province));
      if (p) { provinceCache.set(cleaned, p); return p; }
    }
  } catch (e) {}

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://app.ipdatacloud.com/v2/mcp_query?source=githup&ip=${encodeURIComponent(cleaned)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const p = normalizeProvince(data && data.data && data.data.province);
      if (p) { provinceCache.set(cleaned, p); return p; }
    }
  } catch (e) {}

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://ip.useragentinfo.com/json?ip=${encodeURIComponent(cleaned)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const p = normalizeProvince(data && data.province);
      if (p) { provinceCache.set(cleaned, p); return p; }
    }
  } catch (e) {}

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://whois.pconline.com.cn/ipJson.jsp?ip=${encodeURIComponent(cleaned)}&json=true`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const buf = await res.arrayBuffer();
      const text = new TextDecoder('gbk').decode(buf);
      const data = JSON.parse(text);
      const p = normalizeProvince(data && data.pro);
      if (p) { provinceCache.set(cleaned, p); return p; }
    }
  } catch (e) {}

  provinceCache.set(cleaned, '未知');
  return '未知';
}

const router = express.Router();

app.get('/', (req, res) => res.redirect('/' + STUDENT_ID + '/'));

router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

router.get('/api/myip', async (req, res) => {
  const ip = getClientIp(req);
  const province = await resolveProvince(ip);
  res.json({ province });
});

router.get('/api/messages', (req, res) => {
  db.all('SELECT id, nickname, content, ip, created_at, likes FROM messages ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

router.post('/api/messages', async (req, res) => {
  const nickname = String(req.body.nickname || '匿名树洞').trim().slice(0, 20) || '匿名树洞';
  const content = String(req.body.content || '').trim().slice(0, 500);
  if (!content) return res.status(400).json({ error: '留言内容不能为空' });

  const ip = getClientIp(req);
  const province = await resolveProvince(ip);

  db.run('INSERT INTO messages (nickname, content, ip, likes) VALUES (?, ?, ?, 0)', [nickname, content, province], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, nickname, content, ip: province, likes: 0 });
  });
});

router.post('/api/messages/:id/like', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '无效的留言 ID' });
  db.run('UPDATE messages SET likes = likes + 1 WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT likes FROM messages WHERE id = ?', [id], (e, row) => {
      if (e) return res.status(500).json({ error: e.message });
      if (!row) return res.status(404).json({ error: '留言不存在' });
      res.json({ id, likes: row.likes });
    });
  });
});

app.use('/' + STUDENT_ID, router);
app.use('/' + STUDENT_ID, express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.send('ok'));

app.listen(PORT, () => {
  console.log('本地访问: http://localhost:' + PORT + '/' + STUDENT_ID + '/');
});
