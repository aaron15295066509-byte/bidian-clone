const express = require('express');
const router = express.Router();
const db = require('../db');
const { auth } = require('../middleware/auth');
const axios = require('axios');
const cheerio = require('cheerio');

router.get('/', auth, (req, res) => {
  const { search } = req.query;
  let sql = 'SELECT * FROM articles WHERE user_id = ?';
  const params = [req.user.id];
  if (search) { sql += ' AND (title LIKE ? OR notes LIKE ?)'; const s = `%${search}%`; params.push(s, s); }
  sql += ' ORDER BY created_at DESC';
  res.json(db.prepare(sql).all(...params));
});

router.post('/', auth, async (req, res) => {
  const { url, title, summary, notes } = req.body;
  let t = title, s = summary;
  if (url && !title) {
    try {
      const r = await axios.get(url, { timeout: 5000, headers: { 'User-Agent': 'Mozilla/5.0' } });
      const $ = cheerio.load(r.data);
      t = t || $('meta[property="og:title"]').attr('content') || $('title').text() || url;
      s = s || $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content') || '';
    } catch {}
  }
  const result = db.prepare('INSERT INTO articles (user_id, title, url, summary, notes) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, t || '未命名', url || '', s || '', notes || '');
  res.json(db.prepare('SELECT * FROM articles WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/:id', auth, (req, res) => {
  const { title, url, summary, notes } = req.body;
  db.prepare('UPDATE articles SET title=?, url=?, summary=?, notes=? WHERE id=? AND user_id=?')
    .run(title, url || '', summary || '', notes || '', req.params.id, req.user.id);
  res.json({ success: true });
});

router.delete('/:id', auth, (req, res) => {
  db.prepare('DELETE FROM articles WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

module.exports = router;
