const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');

const router = express.Router();

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseUrls(value) {
  try {
    const urls = JSON.parse(value || '[]');
    return Array.isArray(urls) ? urls : [];
  } catch (error) {
    return [];
  }
}

function findSession(id, userId) {
  const session = db
    .prepare('SELECT * FROM sessions WHERE id = ? AND user_id = ?')
    .get(id, userId);

  if (!session) {
    return null;
  }

  return {
    ...session,
    urls: parseUrls(session.urls),
  };
}

router.get('/', auth, (req, res) => {
  const sessions = db
    .prepare(
      `SELECT *
       FROM sessions
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(req.user.id)
    .map((session) => ({
      ...session,
      urls: parseUrls(session.urls),
    }));

  return res.json({
    message: '获取会话列表成功',
    sessions,
  });
});

router.post('/', auth, (req, res) => {
  const { name, urls } = req.body || {};
  const cleanName = normalizeText(name);
  const cleanUrls = Array.isArray(urls) ? urls.map(normalizeText).filter(Boolean) : [];

  if (!cleanName) {
    return res.status(400).json({ error: '请填写会话名称' });
  }

  const result = db
    .prepare('INSERT INTO sessions (user_id, name, urls) VALUES (?, ?, ?)')
    .run(req.user.id, cleanName, JSON.stringify(cleanUrls));

  return res.status(201).json({
    message: '创建会话成功',
    session: findSession(result.lastInsertRowid, req.user.id),
  });
});

router.delete('/:id', auth, (req, res) => {
  const session = findSession(req.params.id, req.user.id);
  if (!session) {
    return res.status(404).json({ error: '会话不存在' });
  }

  db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(session.id, req.user.id);
  return res.json({ message: '删除会话成功' });
});

module.exports = router;
