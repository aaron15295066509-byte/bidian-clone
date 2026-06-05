const express = require('express');
const router = express.Router();
const db = require('../db');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  const sessions = db.prepare('SELECT * FROM sessions WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json(sessions.map(s => ({ ...s, urls: JSON.parse(s.urls) })));
});

router.post('/', auth, (req, res) => {
  const { name, urls } = req.body;
  if (!name || !urls) return res.status(400).json({ error: '名称和URL列表不能为空' });
  const result = db.prepare('INSERT INTO sessions (user_id, name, urls) VALUES (?, ?, ?)').run(req.user.id, name, JSON.stringify(urls));
  res.json({ id: result.lastInsertRowid, name, urls, created_at: new Date().toISOString() });
});

router.delete('/:id', auth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

module.exports = router;
