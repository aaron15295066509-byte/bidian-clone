const express = require('express');
const router = express.Router();
const db = require('../db');

router.get('/:username', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(req.params.username);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  if (!user.is_public) return res.status(403).json({ error: '该用户未公开书签' });
  const categories = db.prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY sort_order ASC').all(user.id);
  const data = categories.map(c => ({
    ...c,
    bookmarks: db.prepare('SELECT id, title, url, description, favicon FROM bookmarks WHERE category_id = ? ORDER BY sort_order ASC').all(c.id)
  }));
  res.json({ user: { username: user.username, display_name: user.display_name, bio: user.bio }, categories: data });
});

module.exports = router;
