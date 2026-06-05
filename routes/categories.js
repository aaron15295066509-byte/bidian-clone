const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');

const router = express.Router();

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeInteger(value, defaultValue = 0) {
  const number = Number(value);
  return Number.isInteger(number) ? number : defaultValue;
}

function findCategory(id, userId) {
  return db
    .prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?')
    .get(id, userId);
}

router.get('/', auth, (req, res) => {
  const categories = db
    .prepare(
      `SELECT c.id, c.user_id, c.name, c.icon, c.sort_order, COUNT(b.id) AS bookmark_count
       FROM categories c
       LEFT JOIN bookmarks b ON b.category_id = c.id AND b.user_id = c.user_id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY c.sort_order ASC`
    )
    .all(req.user.id);

  return res.json({
    message: '获取分类列表成功',
    categories,
  });
});

router.post('/', auth, (req, res) => {
  const { name, icon } = req.body || {};
  const cleanName = normalizeText(name);
  const cleanIcon = normalizeText(icon) || '📁';

  if (!cleanName) {
    return res.status(400).json({ error: '请填写分类名称' });
  }

  const result = db
    .prepare('INSERT INTO categories (user_id, name, icon) VALUES (?, ?, ?)')
    .run(req.user.id, cleanName, cleanIcon);
  const category = findCategory(result.lastInsertRowid, req.user.id);

  return res.status(201).json({
    message: '创建分类成功',
    category,
  });
});

router.put('/:id', auth, (req, res) => {
  const category = findCategory(req.params.id, req.user.id);
  if (!category) {
    return res.status(404).json({ error: '分类不存在' });
  }

  const { name, icon, sort_order } = req.body || {};
  const cleanName = normalizeText(name);
  const cleanIcon = normalizeText(icon) || '📁';
  const sortOrder = normalizeInteger(sort_order, category.sort_order);

  if (!cleanName) {
    return res.status(400).json({ error: '请填写分类名称' });
  }

  db.prepare(
    `UPDATE categories
     SET name = ?, icon = ?, sort_order = ?
     WHERE id = ? AND user_id = ?`
  ).run(cleanName, cleanIcon, sortOrder, category.id, req.user.id);

  return res.json({
    message: '更新分类成功',
    category: findCategory(category.id, req.user.id),
  });
});

router.delete('/:id', auth, (req, res) => {
  const category = findCategory(req.params.id, req.user.id);
  if (!category) {
    return res.status(404).json({ error: '分类不存在' });
  }

  const removeCategory = db.transaction(() => {
    db.prepare('UPDATE bookmarks SET category_id = NULL WHERE category_id = ? AND user_id = ?')
      .run(category.id, req.user.id);
    db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?')
      .run(category.id, req.user.id);
  });
  removeCategory();

  return res.json({ message: '删除分类成功' });
});

module.exports = router;
