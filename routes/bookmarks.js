const express = require('express');
const router = express.Router();
const db = require('../db');
const { auth } = require('../middleware/auth');
const axios = require('axios');
const cheerio = require('cheerio');

async function fetchMeta(url) {
  try {
    const res = await axios.get(url, { timeout: 5000, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const $ = cheerio.load(res.data);
    const title = $('meta[property="og:title"]').attr('content') || $('title').text() || '';
    const desc = $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content') || '';
    const icon = $('link[rel="icon"]').attr('href') || $('link[rel="shortcut icon"]').attr('href') || '';
    return { title: title.trim(), description: desc.trim(), favicon: icon };
  } catch { return { title: '', description: '', favicon: '' }; }
}

router.get('/', auth, (req, res) => {
  const { category_id, search } = req.query;
  let sql = 'SELECT b.*, c.name as category_name FROM bookmarks b LEFT JOIN categories c ON b.category_id = c.id WHERE b.user_id = ?';
  const params = [req.user.id];
  if (category_id) { sql += ' AND b.category_id = ?'; params.push(category_id); }
  if (search) { sql += ' AND (b.title LIKE ? OR b.url LIKE ? OR b.description LIKE ? OR b.tags LIKE ?)'; const s = `%${search}%`; params.push(s, s, s, s); }
  sql += ' ORDER BY b.sort_order ASC, b.created_at DESC';
  const bookmarks = db.prepare(sql).all(...params);
  res.json(bookmarks);
});

router.post('/', auth, async (req, res) => {
  const { url, title, description, category_id, tags } = req.body;
  if (!url) return res.status(400).json({ error: 'URL不能为空' });
  const meta = title ? {} : await fetchMeta(url);
  const result = db.prepare('INSERT INTO bookmarks (user_id, category_id, title, url, description, tags, favicon) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.user.id, category_id || null, title || meta.title || url, url, description || meta.description || '', tags || '', meta.favicon || '');
  const bm = db.prepare('SELECT b.*, c.name as category_name FROM bookmarks b LEFT JOIN categories c ON b.category_id = c.id WHERE b.id = ?').get(result.lastInsertRowid);
  res.json(bm);
});

router.put('/:id', auth, (req, res) => {
  const { title, url, description, category_id, tags, sort_order } = req.body;
  db.prepare('UPDATE bookmarks SET title=?, url=?, description=?, category_id=?, tags=?, sort_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?')
    .run(title, url, description, category_id || null, tags || '', sort_order || 0, req.params.id, req.user.id);
  const bm = db.prepare('SELECT b.*, c.name as category_name FROM bookmarks b LEFT JOIN categories c ON b.category_id = c.id WHERE b.id = ?').get(req.params.id);
  res.json(bm);
});

router.delete('/:id', auth, (req, res) => {
  db.prepare('DELETE FROM bookmarks WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

router.post('/import', auth, (req, res) => {
  const { html } = req.body;
  if (!html) return res.status(400).json({ error: '请提供书签HTML内容' });
  const $ = cheerio.load(html);
  let count = 0;
  $('DT').each(function() {
    const h3 = $(this).children('H3').first();
    if (h3.length) {
      const catName = h3.text().trim();
      let cat = db.prepare('SELECT id FROM categories WHERE user_id = ? AND name = ?').get(req.user.id, catName);
      if (!cat) {
        const r = db.prepare('INSERT INTO categories (user_id, name) VALUES (?, ?)').run(req.user.id, catName);
        cat = { id: r.lastInsertRowid };
      }
      $(this).find('A').each(function() {
        const a = $(this);
        db.prepare('INSERT INTO bookmarks (user_id, category_id, title, url) VALUES (?, ?, ?, ?)')
          .run(req.user.id, cat.id, a.text().trim(), a.attr('href') || '');
        count++;
      });
    } else {
      $(this).find('A').each(function() {
        const a = $(this);
        db.prepare('INSERT INTO bookmarks (user_id, title, url) VALUES (?, ?, ?)')
          .run(req.user.id, a.text().trim(), a.attr('href') || '');
        count++;
      });
    }
  });
  res.json({ success: true, count });
});

module.exports = router;
