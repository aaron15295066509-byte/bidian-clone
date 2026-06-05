const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/:username', (req, res) => {
  const user = db
    .prepare(
      `SELECT id, username, display_name, bio, avatar, is_public, created_at
       FROM users
       WHERE username = ?`
    )
    .get(req.params.username);

  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  if (!user.is_public) {
    return res.status(403).json({ error: '该用户主页未公开' });
  }

  const categories = db
    .prepare(
      `SELECT id, name, icon, sort_order
       FROM categories
       WHERE user_id = ?
       ORDER BY sort_order ASC`
    )
    .all(user.id)
    .map((category) => ({
      ...category,
      bookmarks: db
        .prepare(
          `SELECT id, category_id, title, url, description, tags, favicon, click_count, sort_order, created_at
           FROM bookmarks
           WHERE user_id = ? AND category_id = ? AND is_public = 1
           ORDER BY sort_order ASC, created_at DESC`
        )
        .all(user.id, category.id),
    }));

  return res.json({
    message: '获取公开主页成功',
    user: {
      id: user.id,
      username: user.username,
      display_name: user.display_name || '',
      bio: user.bio || '',
      avatar: user.avatar || '',
      is_public: Boolean(user.is_public),
      created_at: user.created_at,
    },
    categories,
  });
});

module.exports = router;
