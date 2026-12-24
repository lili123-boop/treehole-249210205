const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const app = express();
const STUDENT_ID = '249210205';
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const rawDb = new DatabaseSync(path.join(__dirname, 'treehole.db'));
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

rawDb.exec(`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  likes INTEGER DEFAULT 0
)`);

const router = express.Router();

app.get('/', (req, res) => {
  res.redirect('/' + STUDENT_ID + '/');
});

router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

router.get('/api/messages', (req, res) => {
  db.all('SELECT * FROM messages ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

router.post('/api/messages', (req, res) => {
  const content = (req.body.content || '').trim();
  if (!content) return res.status(400).json({ error: '内容不能为空' });
  db.run('INSERT INTO messages (content, likes) VALUES (?, 0)', [content], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, content, likes: 0 });
  });
});

router.post('/api/messages/:id/like', (req, res) => {
  const id = Number(req.params.id);
  db.run('UPDATE messages SET likes = likes + 1 WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT likes FROM messages WHERE id = ?', [id], (e, row) => {
      if (e) return res.status(500).json({ error: e.message });
      res.json({ id, likes: row ? row.likes : 0 });
    });
  });
});

app.use('/' + STUDENT_ID, router);
app.use('/' + STUDENT_ID, express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.send('ok'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('打开这个地址：http://localhost:' + PORT + '/' + STUDENT_ID + '/');
});
