const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { SECRET } = require('../middleware/auth');

router.post('/register', (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: '请填写所有必填项' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ? OR username = ?').get(email, username);
  if (existing) return res.status(400).json({ error: '邮箱或用户名已存在' });
  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)').run(username, email, hash);
  const token = jwt.sign({ id: result.lastInsertRowid, username, email }, SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: result.lastInsertRowid, username, email } });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: '请填写邮箱和密码' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: '邮箱或密码错误' });
  }
  const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, username: user.username, email: user.email, display_name: user.display_name, bio: user.bio, is_public: user.is_public } });
});

router.get('/me', require('../middleware/auth').auth, (req, res) => {
  const user = db.prepare('SELECT id, username, email, display_name, bio, is_public, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

router.put('/profile', require('../middleware/auth').auth, (req, res) => {
  const { display_name, bio, is_public } = req.body;
  db.prepare('UPDATE users SET display_name = ?, bio = ?, is_public = ? WHERE id = ?')
    .run(display_name || '', bio || '', is_public ? 1 : 0, req.user.id);
  res.json({ success: true });
});

module.exports = router;
