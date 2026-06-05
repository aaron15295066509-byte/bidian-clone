const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'bidian-secret-v2';

function getBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }

  return header.slice(7).trim();
}

function getUserFromToken(token) {
  const decoded = jwt.verify(token, SECRET);
  return {
    id: decoded.id,
    username: decoded.username,
    email: decoded.email,
  };
}

function auth(req, res, next) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: '请先登录' });
  }

  try {
    req.user = getUserFromToken(token);
    return next();
  } catch (error) {
    return res.status(401).json({ error: '登录状态无效或已过期' });
  }
}

function optionalAuth(req, res, next) {
  const token = getBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    req.user = getUserFromToken(token);
    return next();
  } catch (error) {
    return res.status(401).json({ error: '登录状态无效或已过期' });
  }
}

module.exports = { auth, optionalAuth, SECRET };
