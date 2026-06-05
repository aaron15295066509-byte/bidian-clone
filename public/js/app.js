const API = {
  async get(path) {
    const r = await fetch('/api' + path, { headers: { 'Authorization': 'Bearer ' + localStorage.getItem('token') } });
    if (r.status === 401) { localStorage.removeItem('token'); window.location.href = '/'; }
    return r.json();
  },
  async post(path, body) {
    const r = await fetch('/api' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + localStorage.getItem('token') },
      body: JSON.stringify(body)
    });
    if (r.status === 401) { localStorage.removeItem('token'); window.location.href = '/'; }
    return r.json();
  },
  async put(path, body) {
    const r = await fetch('/api' + path, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + localStorage.getItem('token') },
      body: JSON.stringify(body)
    });
    if (r.status === 401) { localStorage.removeItem('token'); window.location.href = '/'; }
    return r.json();
  },
  async del(path) {
    const r = await fetch('/api' + path, { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + localStorage.getItem('token') } });
    if (r.status === 401) { localStorage.removeItem('token'); window.location.href = '/'; }
    return r.json();
  }
};

function toast(msg, type = 'info') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2500);
}

function getUsername() {
  try { return JSON.parse(localStorage.getItem('user') || '{}').username || ''; } catch { return ''; }
}

function logout() {
  localStorage.removeItem('token'); localStorage.removeItem('user'); window.location.href = '/';
}

function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
