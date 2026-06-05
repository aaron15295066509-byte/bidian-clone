const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { auth, SECRET } = require('../middleware/auth');

const router = express.Router();

function buildToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    SECRET,
    { expiresIn: '30d' }
  );
}

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    display_name: user.display_name || '',
    bio: user.bio || '',
    avatar: user.avatar || '',
    is_public: Boolean(user.is_public),
    created_at: user.created_at,
  };
}

function findUserById(id) {
  return db
    .prepare(
      `SELECT id, username, email, display_name, bio, avatar, is_public, created_at
       FROM users
       WHERE id = ?`
    )
    .get(id);
}

function normalizeIsPublic(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

router.post('/register', (req, res) => {
  const { username, email, password } = req.body || {};
  const cleanUsername = typeof username === 'string' ? username.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (!cleanUsername || !cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: '请填写用户名、邮箱和密码' });
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(cleanUsername, cleanEmail);
  if (existing) {
    return res.status(409).json({ error: '用户名或邮箱已存在' });
  }

  try {
    const passwordHash = bcrypt.hashSync(cleanPassword, 10);
    const result = db
      .prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)')
      .run(cleanUsername, cleanEmail, passwordHash);
    const user = findUserById(result.lastInsertRowid);

    return res.status(201).json({
      message: '注册成功',
      token: buildToken(user),
      user: toPublicUser(user),
    });
  } catch (error) {
    if (error && error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: '用户名或邮箱已存在' });
    }

    return res.status(500).json({ error: '注册失败，请稍后重试' });
  }
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (!cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: '请填写邮箱和密码' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  if (!user || !bcrypt.compareSync(cleanPassword, user.password)) {
    return res.status(401).json({ error: '邮箱或密码错误' });
  }

  return res.json({
    message: '登录成功',
    token: buildToken(user),
    user: toPublicUser(user),
  });
});

router.get('/me', auth, (req, res) => {
  const user = findUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  return res.json({
    message: '获取用户资料成功',
    user: toPublicUser(user),
  });
});

router.put('/profile', auth, (req, res) => {
  const { display_name, bio, avatar, is_public } = req.body || {};

  const displayName = typeof display_name === 'string' ? display_name.trim() : '';
  const cleanBio = typeof bio === 'string' ? bio.trim() : '';
  const cleanAvatar = typeof avatar === 'string' ? avatar.trim() : '';
  const isPublic = normalizeIsPublic(is_public);

  db.prepare(
    `UPDATE users
     SET display_name = ?, bio = ?, avatar = ?, is_public = ?
     WHERE id = ?`
  ).run(displayName, cleanBio, cleanAvatar, isPublic, req.user.id);

  const user = findUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  return res.json({
    message: '资料更新成功',
    user: toPublicUser(user),
  });
});

module.exports = router;
