const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/bookmarks', require('./routes/bookmarks'));
app.use('/api/sessions', require('./routes/sessions'));
app.use('/api/articles', require('./routes/articles'));
app.use('/api/page', require('./routes/pages'));
app.get('/page/*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'page.html')));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.listen(PORT, () => {
  console.log(`笔点克隆版运行在 http://localhost:${PORT}`);
});
