const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const db = require('../db');
const { auth } = require('../middleware/auth');

const router = express.Router();

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeNullableInteger(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function normalizeInteger(value, defaultValue = 0) {
  const number = Number(value);
  return Number.isInteger(number) ? number : defaultValue;
}

function normalizeBooleanInteger(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

function isClicked(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function resolveUrl(baseUrl, value) {
  try {
    return new URL(value, baseUrl).toString();
  } catch (error) {
    return '';
  }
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
    const description =
      normalizeText($('meta[property="og:description"]').attr('content')) ||
      normalizeText($('meta[name="description"]').attr('content'));
    const favicon =
      resolveUrl(url, normalizeText($('link[rel~="icon"]').first().attr('href'))) ||
      resolveUrl(url, '/favicon.ico');

    return { title, description, favicon };
  } catch (error) {
    return { title: '', description: '', favicon: '' };
  }
}

function findBookmark(id, userId) {
  return db
    .prepare('SELECT * FROM bookmarks WHERE id = ? AND user_id = ?')
    .get(id, userId);
}

function categoryBelongsToUser(categoryId, userId) {
  if (categoryId === null) {
    return true;
  }

  return Boolean(
    db.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?').get(categoryId, userId)
  );
}

router.get('/', auth, (req, res) => {
  const where = ['user_id = ?'];
  const params = [req.user.id];
  const categoryId = normalizeNullableInteger(req.query.category_id);
  const search = normalizeText(req.query.search);

  if (categoryId !== null) {
    where.push('category_id = ?');
    params.push(categoryId);
  }

  if (search) {
    where.push('(title LIKE ? OR url LIKE ? OR description LIKE ? OR tags LIKE ?)');
    const keyword = `%${search}%`;
    params.push(keyword, keyword, keyword, keyword);
  }

  const bookmarks = db
    .prepare(
      `SELECT *
       FROM bookmarks
       WHERE ${where.join(' AND ')}
       ORDER BY sort_order ASC, created_at DESC`
    )
    .all(...params);

  return res.json({
    message: '获取书签列表成功',
    bookmarks,
  });
});

router.post('/', auth, async (req, res) => {
  const {
    category_id,
    title,
    url,
    description,
    tags,
    favicon,
    is_public,
    sort_order,
  } = req.body || {};
  const cleanUrl = normalizeText(url);
  const categoryId = normalizeNullableInteger(category_id);

  if (!cleanUrl) {
    return res.status(400).json({ error: '请填写书签链接' });
  }

  if (!categoryBelongsToUser(categoryId, req.user.id)) {
    return res.status(400).json({ error: '分类不存在' });
  }

  const meta = normalizeText(title) ? {} : await fetchMeta(cleanUrl);
  const cleanTitle = normalizeText(title) || meta.title || cleanUrl;
  const cleanDescription = normalizeText(description) || meta.description || '';
  const cleanFavicon = normalizeText(favicon) || meta.favicon || '';

  const result = db
    .prepare(
      `INSERT INTO bookmarks
       (user_id, category_id, title, url, description, tags, favicon, is_public, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      categoryId,
      cleanTitle,
      cleanUrl,
      cleanDescription,
      normalizeText(tags),
      cleanFavicon,
      normalizeBooleanInteger(is_public),
      normalizeInteger(sort_order)
    );

  return res.status(201).json({
    message: '创建书签成功',
    bookmark: findBookmark(result.lastInsertRowid, req.user.id),
  });
});

router.put('/:id', auth, (req, res) => {
  const bookmark = findBookmark(req.params.id, req.user.id);
  if (!bookmark) {
    return res.status(404).json({ error: '书签不存在' });
  }

  const {
    category_id,
    title,
    url,
    description,
    tags,
    favicon,
    is_public,
    sort_order,
    clicked,
  } = req.body || {};
  const categoryId = normalizeNullableInteger(category_id);
  const cleanTitle = normalizeText(title);
  const cleanUrl = normalizeText(url);

  if (!cleanTitle || !cleanUrl) {
    return res.status(400).json({ error: '请填写书签标题和链接' });
  }

  if (!categoryBelongsToUser(categoryId, req.user.id)) {
    return res.status(400).json({ error: '分类不存在' });
  }

  db.prepare(
    `UPDATE bookmarks
     SET category_id = ?,
         title = ?,
         url = ?,
         description = ?,
         tags = ?,
         favicon = ?,
         is_public = ?,
         sort_order = ?,
         click_count = click_count + ?
     WHERE id = ? AND user_id = ?`
  ).run(
    categoryId,
    cleanTitle,
    cleanUrl,
    normalizeText(description),
    normalizeText(tags),
    normalizeText(favicon),
    normalizeBooleanInteger(is_public),
    normalizeInteger(sort_order, bookmark.sort_order),
    isClicked(clicked) ? 1 : 0,
    bookmark.id,
    req.user.id
  );

  return res.json({
    message: '更新书签成功',
    bookmark: findBookmark(bookmark.id, req.user.id),
  });
});

router.delete('/:id', auth, (req, res) => {
  const bookmark = findBookmark(req.params.id, req.user.id);
  if (!bookmark) {
    return res.status(404).json({ error: '书签不存在' });
  }

  db.prepare('DELETE FROM bookmarks WHERE id = ? AND user_id = ?').run(bookmark.id, req.user.id);
  return res.json({ message: '删除书签成功' });
});

router.post('/import', auth, (req, res) => {
  const html = normalizeText(req.body && (req.body.html || req.body.content));
  if (!html) {
    return res.status(400).json({ error: '请提供书签 HTML 内容' });
  }

  const $ = cheerio.load(html);
  const importBookmarks = db.transaction(() => {
    let currentCategoryId = null;
    let categoryCount = 0;
    let bookmarkCount = 0;

    $('h3, a').each((index, element) => {
      const node = $(element);

      if (element.tagName && element.tagName.toLowerCase() === 'h3') {
        const name = normalizeText(node.text());
        if (!name) {
          currentCategoryId = null;
          return;
        }

        const result = db
          .prepare('INSERT INTO categories (user_id, name, icon, sort_order) VALUES (?, ?, ?, ?)')
          .run(req.user.id, name, '📁', categoryCount);
        currentCategoryId = result.lastInsertRowid;
        categoryCount += 1;
        return;
      }

      const href = normalizeText(node.attr('href'));
      if (!href) {
        return;
      }

      const title = normalizeText(node.text()) || href;
      const tags = normalizeText(node.attr('tags'));
      const icon = normalizeText(node.attr('icon')) || normalizeText(node.attr('icon_uri'));
      db.prepare(
        `INSERT INTO bookmarks
         (user_id, category_id, title, url, description, tags, favicon, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(req.user.id, currentCategoryId, title, href, '', tags, icon, bookmarkCount);
      bookmarkCount += 1;
    });

    return { categoryCount, bookmarkCount };
  });

  const result = importBookmarks();
  return res.status(201).json({
    message: '导入书签成功',
    imported: result,
  });
});

router.post('/click/:id', auth, (req, res) => {
  const bookmark = findBookmark(req.params.id, req.user.id);
  if (!bookmark) {
    return res.status(404).json({ error: '书签不存在' });
  }

  db.prepare(
    `UPDATE bookmarks
     SET click_count = click_count + 1
     WHERE id = ? AND user_id = ?`
  ).run(bookmark.id, req.user.id);

  return res.json({
    message: '记录点击成功',
    bookmark: findBookmark(bookmark.id, req.user.id),
  });
});

module.exports = router;
