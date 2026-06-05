const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const db = require('../db');
const { auth } = require('../middleware/auth');

const router = express.Router();

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeBooleanInteger(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

async function fetchMeta(url) {
  try {
    const response = await axios.get(url, {
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BidianBot/1.0)',
      },
    });
    const $ = cheerio.load(response.data);
    const title =
      normalizeText($('meta[property="og:title"]').attr('content')) ||
      normalizeText($('title').first().text());
    const summary =
      normalizeText($('meta[property="og:description"]').attr('content')) ||
      normalizeText($('meta[name="description"]').attr('content'));

    return { title, summary };
  } catch (error) {
    return { title: '', summary: '' };
  }
}

function findArticle(id, userId) {
  return db
    .prepare('SELECT * FROM articles WHERE id = ? AND user_id = ?')
    .get(id, userId);
}

router.get('/', auth, (req, res) => {
  const search = normalizeText(req.query.search);
  const params = [req.user.id];
  let searchSql = '';

  if (search) {
    searchSql = 'AND (title LIKE ? OR notes LIKE ? OR url LIKE ?)';
    const keyword = `%${search}%`;
    params.push(keyword, keyword, keyword);
  }

  const articles = db
    .prepare(
      `SELECT *
       FROM articles
       WHERE user_id = ? ${searchSql}
       ORDER BY created_at DESC`
    )
    .all(...params);

  return res.json({
    message: '获取文章列表成功',
    articles,
  });
});

router.post('/', auth, async (req, res) => {
  const { title, url, summary, notes, is_read } = req.body || {};
  const cleanUrl = normalizeText(url);
  const meta = cleanUrl && !normalizeText(title) ? await fetchMeta(cleanUrl) : {};
  const cleanTitle = normalizeText(title) || meta.title || cleanUrl;

  if (!cleanTitle) {
    return res.status(400).json({ error: '请填写文章标题或链接' });
  }

  const result = db
    .prepare(
      `INSERT INTO articles (user_id, title, url, summary, notes, is_read)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      cleanTitle,
      cleanUrl,
      normalizeText(summary) || meta.summary || '',
      normalizeText(notes),
      normalizeBooleanInteger(is_read)
    );

  return res.status(201).json({
    message: '创建文章成功',
    article: findArticle(result.lastInsertRowid, req.user.id),
  });
});

router.put('/:id', auth, (req, res) => {
  const article = findArticle(req.params.id, req.user.id);
  if (!article) {
    return res.status(404).json({ error: '文章不存在' });
  }

  const { title, url, summary, notes, is_read } = req.body || {};
  const cleanTitle = normalizeText(title);

  if (!cleanTitle) {
    return res.status(400).json({ error: '请填写文章标题' });
  }

  db.prepare(
    `UPDATE articles
     SET title = ?, url = ?, summary = ?, notes = ?, is_read = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    cleanTitle,
    normalizeText(url),
    normalizeText(summary),
    normalizeText(notes),
    normalizeBooleanInteger(is_read),
    article.id,
    req.user.id
  );

  return res.json({
    message: '更新文章成功',
    article: findArticle(article.id, req.user.id),
  });
});

router.delete('/:id', auth, (req, res) => {
  const article = findArticle(req.params.id, req.user.id);
  if (!article) {
    return res.status(404).json({ error: '文章不存在' });
  }

  db.prepare('DELETE FROM articles WHERE id = ? AND user_id = ?').run(article.id, req.user.id);
  return res.json({ message: '删除文章成功' });
});

module.exports = router;
