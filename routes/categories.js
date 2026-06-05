const express = require('express');
const router = express.Router();
const db = require('../db');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
  const cats = db.prepare('SELECT c.*, (SELECT COUNT(*) FROM bookmarks WHERE category_id = c.id) as count FROM categories c WHERE c.user_id = ? ORDER BY c.sort_order ASC, c.name ASC').all(req.user.id);
  res.json(cats);
});

router.post('/', auth, (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: '分类名称不能为空' });
  const result = db.prepare('INSERT INTO categories (user_id, name) VALUES (?, ?)').run(req.user.id, name);
  res.json(db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/:id', auth, (req, res) => {
  const { name, sort_order } = req.body;
  db.prepare('UPDATE categories SET name=?, sort_order=? WHERE id=? AND user_id=?').run(name, sort_order || 0, req.params.id, req.user.id);
  res.json({ success: true });
});

router.delete('/:id', auth, (req, res) => {
  db.prepare('UPDATE bookmarks SET category_id = NULL WHERE category_id = ? AND user_id = ?').run(req.params.id, req.user.id);
  db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

module.exports = router;
