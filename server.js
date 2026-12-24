'use strict';

/**
 * AGHA NL Digital Store — self-hosted clone
 * Node.js + Express + JSON file store (no external DB needed)
 *
 * Run:  npm install && npm start   (default port 3000)
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const store = require('./src/store');
const auth = require('./src/auth');
const R = require('./src/render');
const P = require('./src/pages');

const app = express();
const PORT = process.env.PORT || 3000;

store.init();

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Serve pre-generated thumbnails when ?w=240 / ?w=640 is requested
app.get('/media/:file', (req, res, next) => {
  const w = parseInt(req.query.w, 10);
  if (w && [240, 640].includes(w)) {
    const stem = path.basename(req.params.file, path.extname(req.params.file));
    const thumb = path.join(PUBLIC_DIR, 'media', 'thumbs', stem + '-' + w + '.webp');
    if (fs.existsSync(thumb)) return res.sendFile(thumb);
  }
  next();
});

app.use(express.static(PUBLIC_DIR, { maxAge: '1h' }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function saveUpload(file, prefix) {
  if (!file || !file.buffer) return null;
  const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'];
  let ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowed.includes(ext)) ext = '.jpg';
  const name = prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.buffer);
  return '/uploads/' + name;
}

function findOrderByRef(refId) {
  return store.get().orders.find(o => o.refId === refId) || null;
}

function findOrderByCode(code) {
  const c = String(code || '').trim().toUpperCase();
  return store.get().orders.find(o => String(o.code).toUpperCase() === c) || null;
}

function findOrderByKey(key) {
  const k = String(key || '').trim().toUpperCase();
  return store.get().orders.find(o => String(o.key || '').toUpperCase() === k) || null;
}

function calcVoucher(voucherCode, price) {
  const code = String(voucherCode || '').trim().toUpperCase();
  if (!code) return { discount: 0, voucher: null };
  const v = (store.get().vouchers || []).find(x => String(x.code).toUpperCase() === code && x.active);
  if (!v) return { discount: 0, voucher: null, error: 'Voucher tidak ditemukan' };
  if (Number(v.min) && price < Number(v.min)) {
    return { discount: 0, voucher: null, error: 'Minimal belanja ' + R.money(v.min) };
  }
  let discount = v.type === 'percent' ? Math.floor(price * Number(v.value) / 100) : Number(v.value);
  discount = Math.max(0, Math.min(Number(price) || 0, Math.round(discount)));
  return { discount, voucher: v };
}

function maskName(name) {
  const n = String(name || 'Pembeli').trim();
  if (n.length <= 2) return n.charAt(0) + '*';
  return n.slice(0, Math.max(2, Math.ceil(n.length / 2))) + '***';
}

function wantsJson(req) {
  return (req.headers.accept || '').includes('application/json') ||
    (req.headers['content-type'] || '').includes('application/json');
}

function requireLogin(req, res, next) {
  const user = auth.getUser(req);
  if (!user) {
    if (wantsJson(req)) return res.status(401).json({ success: false, redirect: '/login' });
    return res.redirect('/login?redirect=' + encodeURIComponent(req.originalUrl));
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  const user = auth.getUser(req);
  if (!user || !user.isAdmin) {
    if (wantsJson(req)) return res.status(403).json({ success: false, message: 'forbidden' });
    return res.redirect('/login?redirect=/admin');
  }
  req.user = user;
  next();
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

app.get('/', (req, res) => {
  const user = auth.getUser(req);
  res.type('html').send(R.renderHome(user));
});

app.get('/login', (req, res) => {
  const user = auth.getUser(req);
  const redirect = typeof req.query.redirect === 'string' ? req.query.redirect : '/';
  if (user) return res.redirect(redirect);
  res.type('html').send(R.renderFile('login.html', {
    REDIRECT: R.escAttr(redirect),
    LOGIN_ERROR: ''
  }));
});

app.post('/login', (req, res, next) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const redirect = typeof req.body.redirect === 'string' && req.body.redirect.startsWith('/') ? req.body.redirect : '/';
  const u = store.findUserByUsername(username);
  if (!u || !store.verifyPassword(password, u.salt, u.hash)) {
    return res.type('html').send(R.renderFile('login.html', {
      REDIRECT: R.escAttr(redirect),
      LOGIN_ERROR: '<div class="pg-err" style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4);color:#f87171;font-size:12px;">Username atau password salah.</div>'
    }));
  }
  auth.setAuthCookies(req, res, u);
  res.redirect(u.isAdmin && redirect === '/' ? '/admin' : redirect);
});

app.get('/register', (req, res) => {
  const user = auth.getUser(req);
  if (user) return res.redirect('/');
  res.type('html').send(R.renderFile('register.html', { REGISTER_ERROR: '' }));
});

app.post('/register', (req, res) => {
  const db = store.get();
  const username = String(req.body.username || '').trim();
  const wa = String(req.body.wa || '').replace(/[\s\-()]/g, '');
  const password = String(req.body.password || '');
  const confirm = String(req.body.confirmPassword || '');

  const fail = (msg) => res.type('html').send(R.renderFile('register.html', {
    REGISTER_ERROR: '<div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4);color:#f87171;font-size:12px;">' + R.esc(msg) + '</div>'
  }));

  if (!/^[a-zA-Z0-9]{4,20}$/.test(username)) return fail('Username minimal 4 karakter, hanya huruf dan angka.');
  if (!/^(\+62|62|0)[0-9]{8,13}$/.test(wa)) return fail('Nomor WhatsApp tidak valid (contoh 08123456789).');
  if (password.length < 8) return fail('Password minimal 8 karakter.');
  if (password !== confirm) return fail('Konfirmasi password tidak sama.');
  if (store.findUserByUsername(username)) return fail('Username sudah dipakai, pilih yang lain.');

  const { salt, hash } = store.hashPassword(password);
  const user = {
    id: store.uid(),
    username,
    wa,
    salt,
    hash,
    isAdmin: false,
    isReseller: false,
    resellerCode: '',
    balance: 0,
    photo: '',
    createdAt: Date.now()
  };
  db.users.push(user);
  store.save();
  auth.setAuthCookies(req, res, user);
  res.redirect('/');
});

app.get('/logout', (req, res) => {
  auth.clearAuthCookies(res);
  res.redirect('/');
});

app.get('/dashboard', requireLogin, (req, res) => {
  const msg = typeof req.query.msg === 'string' ? req.query.msg : '';
  const ok = req.query.ok === '1';
  res.type('html').send(P.dashboardPage(req.user, { msg, ok }));
});

app.get('/invoice', (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  res.type('html').send(R.renderInvoicePage(code, auth.getUser(req)));
});

app.post('/invoice', (req, res) => {
  const code = String(req.body.code || '');
  res.type('html').send(R.renderInvoicePage(code, auth.getUser(req)));
});

app.get('/informasi', (req, res) => {
  const tab = ['cara-beli', 'faq', 'syarat'].includes(req.query.tab) ? req.query.tab : 'cara-beli';
  const content = R.readView('info-' + tab + '.html');
  const tabsHtml = `
<div class="max-w-2xl mx-auto">
  <div class="mb-6">
    <h1 class="text-2xl font-black text-zinc-900">Informasi</h1>
    <p class="text-zinc-500 text-sm mt-0.5">Semua yang perlu kamu tahu sebelum &amp; sesudah belanja</p>
  </div>
  <div class="flex gap-2 mb-6 overflow-x-auto" style="scrollbar-width:none;">
    <a href="/informasi?tab=cara-beli" class="flex-shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${tab === 'cara-beli' ? 'bg-red-600 text-white' : 'bg-zinc-50 text-zinc-500 border border-zinc-200'}">
      <iconify-icon icon="mdi:cart-outline" class="align-middle mr-1"></iconify-icon>Cara Beli
    </a>
    <a href="/informasi?tab=faq" class="flex-shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${tab === 'faq' ? 'bg-red-600 text-white' : 'bg-zinc-50 text-zinc-500 border border-zinc-200'}">
      <iconify-icon icon="mdi:help-circle-outline" class="align-middle mr-1"></iconify-icon>FAQ / Bantuan
    </a>
    <a href="/informasi?tab=syarat" class="flex-shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${tab === 'syarat' ? 'bg-red-600 text-white' : 'bg-zinc-50 text-zinc-500 border border-zinc-200'}">
      <iconify-icon icon="mdi:file-document-outline" class="align-middle mr-1"></iconify-icon>Syarat Ketentuan
    </a>
  </div>
  ${content}
</div>`;
  const page = R.renderFile('informasi.html', { INFO_CONTENT: tabsHtml });
  res.type('html').send(page);
});

app.get('/reseller', (req, res) => {
  const user = auth.getUser(req);
  const s = store.get().settings;
  let joinBlock;
  if (!user) {
    joinBlock = `
    <a href="/login?redirect=/reseller" class="btn-primary" style="width:100%;padding:13px;font-size:14px;border-radius:10px;text-decoration:none;display:flex;align-items:center;justify-content:center;gap:6px;">
        <iconify-icon icon="mdi:login" style="font-size:16px;"></iconify-icon> Login untuk Bergabung
    </a>
    <p style="font-size:11px;color:var(--text-3);text-align:center;margin-top:10px;">Belum punya akun? <a href="/register" style="color:var(--blue);text-decoration:none;">Daftar gratis</a></p>`;
  } else if (user.isReseller) {
    joinBlock = `
    <div style="text-align:center;padding:14px;border-radius:10px;background:rgba(34,197,94,.1);border:1px solid rgba(34,197,94,.35);">
        <div style="font-size:13px;font-weight:900;color:#4ade80;">Kamu sudah jadi Reseller VIP</div>
        <div style="font-size:11px;color:var(--text-3);margin-top:6px;">Kode Reseller: <b style="color:var(--text-1);">${R.esc(user.resellerCode || '-')}</b></div>
        <div style="font-size:11px;color:var(--text-3);margin-top:4px;">Diskon ${Number(s.resellerDiscount || 0)}% berlaku otomatis di semua produk.</div>
    </div>
    <a href="/" class="btn-primary" style="width:100%;padding:13px;font-size:14px;border-radius:10px;text-decoration:none;display:flex;align-items:center;justify-content:center;gap:6px;margin-top:10px;">Belanja Sekarang</a>`;
  } else {
    joinBlock = `
    <form method="POST" action="/reseller/join">
        <button type="submit" class="btn-primary" style="width:100%;padding:13px;font-size:14px;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:6px;border:none;cursor:pointer;font-weight:800;">
            <iconify-icon icon="mdi:crown" style="font-size:16px;"></iconify-icon> Gabung Reseller VIP
        </button>
    </form>
    <p style="font-size:11px;color:var(--text-3);text-align:center;margin-top:10px;">Dibayar dari saldo (kalau cukup) atau via QRIS · Saldo kamu: <b style="color:var(--text-1);">${R.money(user.balance || 0)}</b></p>`;
  }
  const html = R.renderFile('reseller.html', {
    JOIN_BLOCK: joinBlock,
    RESELLER_PRICE: R.money(s.resellerPrice || 50000)
  });
  res.type('html').send(html);
});

app.post('/reseller/join', requireLogin, (req, res) => {
  const db = store.get();
  const user = req.user;
  if (user.isReseller) return res.redirect('/reseller');
  const price = Number(db.settings.resellerPrice) || 50000;

  if (Number(user.balance || 0) >= price) {
    user.balance = Number(user.balance) - price;
    user.isReseller = true;
    user.resellerCode = store.uniqueResellerCode(user.username);
    store.save();
    auth.setAuthCookies(req, res, user);
    return res.redirect('/reseller');
  }

  const order = {
    id: store.uid(),
    refId: crypto.randomBytes(8).toString('hex'),
    code: store.newOrderCode(),
    type: 'reseller',
    userId: user.id,
    productId: null,
    productName: 'Keanggotaan Reseller VIP',
    durationLabel: 'Selamanya',
    durationDays: 0,
    qty: 1,
    unitPrice: price,
    subtotal: price,
    discount: 0,
    total: price,
    voucherCode: '',
    customerName: user.username,
    wa: user.wa || '',
    status: 'pending',
    key: '',
    createdAt: Date.now(),
    paidAt: null,
    expireAt: Date.now() + 24 * 3600 * 1000
  };
  db.orders.push(order);
  store.save();
  res.redirect('/pay/' + order.refId);
});

app.get('/activate-key', requireLogin, (req, res) => {
  res.type('html').send(P.activateKeyPage(req.user, {}));
});

app.post('/activate-key', requireLogin, (req, res) => {
  const key = String(req.body.key || '').trim();
  const order = findOrderByKey(key);
  res.type('html').send(P.activateKeyPage(req.user, {
    key,
    result: P.activateKeyResult(order, key)
  }));
});

app.get('/pay/:refId', (req, res) => {
  const order = findOrderByRef(req.params.refId);
  if (!order) return res.status(404).type('html').send(R.shell({ content: '<div class="p-pay-missing" style="padding:40px;text-align:center;color:var(--text-2);">Pesanan tidak ditemukan. <a href="/" style="color:var(--accent-bright);">Kembali ke beranda</a></div>' }));
  res.type('html').send(P.payPage(order));
});

app.post('/pay/:refId/confirm', (req, res) => {
  const order = findOrderByRef(req.params.refId);
  if (order && order.status === 'pending') {
    order.status = 'waiting';
    order.waitingAt = Date.now();
    store.save();
  }
  res.redirect('/pay/' + req.params.refId);
});

/* ------------------------------------------------------------------ */
/* Public APIs                                                         */
/* ------------------------------------------------------------------ */

app.get('/api/products', (req, res) => {
  const user = auth.getUser(req);
  const list = store.get().products.map(p => ({
    id: p.id,
    name: p.name,
    image: p.image,
    category: p.category,
    categories: p.categories,
    items: (p.durations || []).map(d => ({ p: R.priceFor(user, d.p), l: d.l }))
  }));
  res.json(list);
});

app.get('/api/notifications', (req, res) => {
  const list = store.get().orders
    .filter(o => o.status === 'paid')
    .sort((a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt))
    .slice(0, 10)
    .map(o => ({
      id: o.id,
      buyerName: maskName(o.customerName || 'Pembeli'),
      productName: o.productName,
      price: o.total
    }));
  res.json(list);
});

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const u = store.findUserByUsername(username);
  if (!u || !store.verifyPassword(password, u.salt, u.hash)) {
    return res.json({ success: false, message: 'Username atau password salah.' });
  }
  auth.setAuthCookies(req, res, u);
  res.json({ success: true, redirect: u.isAdmin ? '/admin' : '/' });
});

app.post('/api/auth/register', (req, res) => {
  const db = store.get();
  const username = String(req.body.username || '').trim();
  const wa = String(req.body.wa || '').replace(/[\s\-()]/g, '');
  const password = String(req.body.password || '');
  const confirm = req.body.confirmPassword == null ? password : String(req.body.confirmPassword);

  if (!/^[a-zA-Z0-9]{4,20}$/.test(username)) return res.json({ success: false, message: 'Username minimal 4 karakter, hanya huruf dan angka.' });
  if (!/^(\+62|62|0)[0-9]{8,13}$/.test(wa)) return res.json({ success: false, message: 'Nomor WhatsApp tidak valid (contoh 08123456789).' });
  if (password.length < 8) return res.json({ success: false, message: 'Password minimal 8 karakter.' });
  if (password !== confirm) return res.json({ success: false, message: 'Konfirmasi password tidak sama.' });
  if (store.findUserByUsername(username)) return res.json({ success: false, message: 'Username sudah dipakai, pilih yang lain.' });

  const { salt, hash } = store.hashPassword(password);
  const user = {
    id: store.uid(),
    username,
    wa,
    salt,
    hash,
    isAdmin: false,
    isReseller: false,
    resellerCode: '',
    balance: 0,
    photo: '',
    createdAt: Date.now()
  };
  db.users.push(user);
  store.save();
  auth.setAuthCookies(req, res, user);
  res.json({ success: true, redirect: '/' });
});

app.post('/api/voucher/check', (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const price = Number(req.body.price) || 0;
  const v = (store.get().vouchers || []).find(x => String(x.code).toUpperCase() === code && x.active);
  if (!v) return res.json({ valid: false, error: 'Voucher tidak ditemukan' });
  if (Number(v.min) && price < Number(v.min)) {
    return res.json({ valid: false, error: 'Minimal belanja ' + R.money(v.min) });
  }
  let discount = v.type === 'percent' ? Math.floor(price * Number(v.value) / 100) : Number(v.value);
  discount = Math.max(0, Math.min(price, Math.round(discount)));
  res.json({ valid: true, code: v.code, discount });
});

/* ------------------------------------------------------------------ */
/* Order creation                                                      */
/* ------------------------------------------------------------------ */

function buildOrderFromRequest(req) {
  const db = store.get();
  const user = req.user || null;
  const body = req.body || {};

  const product = db.products.find(p => p.id === body.productId);
  if (!product) return { error: 'Produk tidak ditemukan' };
  if (R.productStatus(product) === 'maint') return { error: 'Produk sedang maintenance, coba lagi nanti.' };
  if (R.productStatus(product) === 'out') return { error: 'Stok produk sedang habis.' };

  const durValue = body.duration;
  const durUnit = body.durationUnit || 'd';
  const option = (product.durations || []).find(d =>
    (d.d != null && String(d.d) === String(durValue) && String(d.u || 'd') === String(durUnit)) ||
    String(d.l) === String(durValue)
  );
  if (!option) return { error: 'Durasi tidak ditemukan untuk produk ini.' };
  if (Number(option.s) <= 0 && !Number(option.k)) return { error: 'Stok untuk durasi ini habis.' };

  const customerName = String(body.customerName || '').trim();
  const wa = String(body.wa || '').trim().replace(/[\s\-()]/g, '');
  if (!customerName) return { error: 'Masukkan nama kamu' };
  if (!/^(\+62|62|0)[0-9]{8,13}$/.test(wa)) return { error: 'Nomor WhatsApp tidak valid (contoh 08123456789)' };

  let qty = Math.max(1, Math.min(10, parseInt(body.qty, 10) || 1));
  if (Number(option.s) > 0 && !Number(option.k)) qty = Math.min(qty, Number(option.s));

  const unitPrice = R.priceFor(user, option.p);
  const subtotal = unitPrice * qty;

  const { discount, voucher } = calcVoucher(body.voucherCode, subtotal);
  const total = Math.max(0, subtotal - discount);

  const dUnit = option.u || 'd';
  const durationDays = dUnit === 'h' ? Math.max(1, Math.ceil((Number(option.d) || 1) / 24)) : (Number(option.d) || 0);

  const order = {
    id: store.uid(),
    refId: crypto.randomBytes(8).toString('hex'),
    code: store.newOrderCode(),
    type: 'product',
    userId: user ? user.id : null,
    productId: product.id,
    productName: product.name,
    durationLabel: option.l,
    durationDays,
    qty,
    unitPrice,
    subtotal,
    discount,
    voucherCode: voucher ? voucher.code : '',
    total,
    customerName,
    wa,
    status: 'pending',
    key: '',
    createdAt: Date.now(),
    paidAt: null,
    expireAt: Date.now() + 24 * 3600 * 1000
  };

  return { order };
}

app.post('/create-order', (req, res) => {
  const user = auth.getUser(req);
  req.user = user;
  const built = buildOrderFromRequest(req);
  if (built.error) return res.json({ success: false, message: built.error });

  const order = built.order;
  store.get().orders.push(order);
  store.save();
  res.json({ success: true, refId: order.refId, code: order.code });
});

app.post('/wallet/buy', (req, res) => {
  const user = auth.getUser(req);
  if (!user) return res.json({ success: false, redirect: '/login' });
  req.user = user;
  const built = buildOrderFromRequest(req);
  if (built.error) return res.json({ success: false, message: built.error });

  const order = built.order;
  if (Number(user.balance || 0) < order.total) {
    return res.json({ success: false, message: 'insufficient_balance', plainMessage: 'Saldo tidak cukup, top up dulu' });
  }
  user.balance = Number(user.balance) - order.total;
  order.status = 'paid';
  order.paidAt = Date.now();
  order.key = store.newKey();
  order.paidWith = 'balance';
  store.get().orders.push(order);
  store.save();
  res.json({ success: true, code: order.code, refId: order.refId });
});

app.post('/profile/photo', requireLogin, upload.single('photo'), (req, res) => {
  const url = saveUpload(req.file, 'avatar');
  if (!url) return res.json({ success: false, message: 'File foto tidak ditemukan' });
  req.user.photo = url;
  store.save();
  auth.setAuthCookies(req, res, req.user);
  res.json({ success: true, photo: url });
});

/* ------------------------------------------------------------------ */
/* Admin panel                                                         */
/* ------------------------------------------------------------------ */

app.get('/admin', requireAdmin, (req, res) => {
  const tab = ['overview', 'products', 'orders', 'users', 'vouchers', 'reviews', 'settings'].includes(req.query.tab) ? req.query.tab : 'overview';
  const opts = {
    tab,
    msg: typeof req.query.msg === 'string' ? req.query.msg : '',
    ok: req.query.ok === '1',
    filter: typeof req.query.status === 'string' ? req.query.status : ''
  };
  if (tab === 'products') {
    const edit = req.query.edit;
    if (edit === 'new') {
      opts.editProduct = { id: '', name: '', category: '', categories: [], status: 'online', channel: '', sold: '0+ terjual', image: '', durations: [] };
    } else if (typeof edit === 'string' && edit) {
      const p = store.get().products.find(x => x.id === edit);
      if (p) opts.editProduct = p;
    }
  }
  res.type('html').send(P.adminPage(req.user, opts));
});

app.post('/admin/product/save', requireAdmin, upload.single('imageFile'), (req, res) => {
  const db = store.get();
  const b = req.body;
  let p = b.id ? db.products.find(x => x.id === b.id) : null;
  const isNew = !p;
  if (!p) p = { id: store.uid(), durations: [] };

  p.name = String(b.name || '').trim();
  p.category = String(b.category || '').trim();
  p.categories = String(b.categories || '').split(',').map(s => s.trim()).filter(Boolean);
  p.status = ['online', 'maint', 'out'].includes(b.status) ? b.status : 'online';
  p.maintenance = p.status === 'maint';
  p.channel = String(b.channel || '').trim();
  p.sold = String(b.sold || '0+ terjual').trim();
  const uploaded = saveUpload(req.file, 'product');
  p.image = uploaded || String(b.image || '').trim();

  const durations = [];
  String(b.durations || '').split(/\r?\n/).forEach(line => {
    const raw = line.trim();
    if (!raw) return;
    const parts = raw.split('|').map(s => s.trim());
    const label = parts[0] || '';
    if (!label) return;
    const d = parts[1] === '' || parts[1] == null ? null : Number(parts[1]);
    const u = parts[2] === 'h' ? 'h' : 'd';
    const price = Number(parts[3] || 0);
    const stock = parts[4] == null || parts[4] === '' ? 20 : Number(parts[4]);
    const k = Number(parts[5] || 0) ? 1 : 0;
    durations.push({ l: label, d, u, p: price, s: stock, k });
  });
  p.durations = durations;

  if (isNew) db.products.unshift(p);
  store.save();
  res.redirect('/admin?tab=products&ok=1&msg=' + encodeURIComponent('Produk disimpan'));
});

app.post('/admin/product/delete', requireAdmin, (req, res) => {
  const db = store.get();
  const id = String(req.body.id || '');
  db.products = db.products.filter(p => p.id !== id);
  store.save();
  res.redirect('/admin?tab=products&ok=1&msg=' + encodeURIComponent('Produk dihapus'));
});

app.post('/admin/order/save', requireAdmin, (req, res) => {
  const db = store.get();
  const o = db.orders.find(x => x.id === req.body.id);
  if (o) {
    const newStatus = ['pending', 'waiting', 'paid', 'cancelled'].includes(req.body.status) ? req.body.status : o.status;
    const keyInput = String(req.body.key || '').trim().toUpperCase();
    if (keyInput) o.key = keyInput;

    if (newStatus === 'paid' && o.status !== 'paid') {
      o.paidAt = Date.now();
      if (!o.key) o.key = store.newKey();
      if (o.type === 'reseller' && o.userId) {
        const u = db.users.find(x => x.id === o.userId);
        if (u && !u.isReseller) {
          u.isReseller = true;
          u.resellerCode = store.uniqueResellerCode(u.username);
        }
      }
    }
    o.status = newStatus;
    store.save();
  }
  res.redirect('/admin?tab=orders&ok=1&msg=' + encodeURIComponent('Pesanan diperbarui'));
});

app.post('/admin/user/save', requireAdmin, (req, res) => {
  const db = store.get();
  const u = db.users.find(x => x.id === req.body.id);
  if (u) {
    u.balance = Math.max(0, Number(req.body.balance) || 0);
    const wasReseller = u.isReseller;
    u.isReseller = req.body.isReseller === 'on';
    if (u.isReseller && !wasReseller) u.resellerCode = store.uniqueResellerCode(u.username);
    if (!u.isAdmin) u.isAdmin = req.body.isAdmin === 'on';
    store.save();
  }
  res.redirect('/admin?tab=users&ok=1&msg=' + encodeURIComponent('Pengguna diperbarui'));
});

app.post('/admin/voucher/save', requireAdmin, (req, res) => {
  const db = store.get();
  const code = String(req.body.code || '').trim().toUpperCase();
  if (!code) return res.redirect('/admin?tab=vouchers');
  const existing = db.vouchers.find(v => v.code.toUpperCase() === code);
  const data = {
    code,
    type: req.body.type === 'fixed' ? 'fixed' : 'percent',
    value: Math.max(0, Number(req.body.value) || 0),
    min: Math.max(0, Number(req.body.min) || 0),
    active: true
  };
  if (existing) Object.assign(existing, data);
  else db.vouchers.push(data);
  store.save();
  res.redirect('/admin?tab=vouchers&ok=1&msg=' + encodeURIComponent('Voucher disimpan'));
});

app.post('/admin/voucher/delete', requireAdmin, (req, res) => {
  const db = store.get();
  const code = String(req.body.code || '').toUpperCase();
  db.vouchers = db.vouchers.filter(v => v.code.toUpperCase() !== code);
  store.save();
  res.redirect('/admin?tab=vouchers&ok=1&msg=' + encodeURIComponent('Voucher dihapus'));
});

app.post('/admin/review/save', requireAdmin, (req, res) => {
  const db = store.get();
  db.reviews.push({
    id: store.uid(),
    name: String(req.body.name || '').trim(),
    rating: Math.max(1, Math.min(5, Number(req.body.rating) || 5)),
    product: String(req.body.product || '').trim(),
    text: String(req.body.text || '').trim(),
    time: 'baru saja'
  });
  store.save();
  res.redirect('/admin?tab=reviews&ok=1&msg=' + encodeURIComponent('Ulasan ditambahkan'));
});

app.post('/admin/review/delete', requireAdmin, (req, res) => {
  const db = store.get();
  db.reviews = db.reviews.filter(r => r.id !== req.body.id);
  store.save();
  res.redirect('/admin?tab=reviews&ok=1&msg=' + encodeURIComponent('Ulasan dihapus'));
});

app.post('/admin/settings/save', requireAdmin, upload.fields([{ name: 'bannerFile', maxCount: 1 }, { name: 'qrisFile', maxCount: 1 }]), (req, res) => {
  const s = store.get().settings;
  const b = req.body;
  ['siteName', 'tagline', 'wa', 'telegram', 'instagram', 'youtube', 'marquee', 'banner', 'qris', 'qrisNote', 'bankInfo'].forEach(k => {
    if (b[k] != null) s[k] = String(b[k]).trim();
  });
  s.resellerPrice = Math.max(0, Number(b.resellerPrice) || 0);
  s.resellerDiscount = Math.min(90, Math.max(0, Number(b.resellerDiscount) || 0));

  if (req.files && req.files.bannerFile && req.files.bannerFile[0]) {
    const u = saveUpload(req.files.bannerFile[0], 'banner');
    if (u) s.banner = u;
  }
  if (req.files && req.files.qrisFile && req.files.qrisFile[0]) {
    const u = saveUpload(req.files.qrisFile[0], 'qris');
    if (u) s.qris = u;
  }
  store.save();
  res.redirect('/admin?tab=settings&ok=1&msg=' + encodeURIComponent('Pengaturan disimpan'));
});

app.post('/admin/category/add', requireAdmin, (req, res) => {
  const db = store.get();
  const slug = String(req.body.slug || '').trim().toLowerCase();
  const label = String(req.body.label || '').trim();
  if (slug && label && !db.categories.some(c => c.slug === slug)) {
    db.categories.push({ slug, label });
    store.save();
  }
  res.redirect('/admin?tab=settings&ok=1&msg=' + encodeURIComponent('Kategori ditambahkan'));
});

app.post('/admin/category/delete', requireAdmin, (req, res) => {
  const db = store.get();
  db.categories = db.categories.filter(c => c.slug !== String(req.body.slug || ''));
  store.save();
  res.redirect('/admin?tab=settings&ok=1&msg=' + encodeURIComponent('Kategori dihapus'));
});

app.post('/admin/password', requireAdmin, (req, res) => {
  const pw = String(req.body.password || '');
  if (pw.length >= 6) {
    const { salt, hash } = store.hashPassword(pw);
    req.user.salt = salt;
    req.user.hash = hash;
    store.save();
    res.redirect('/admin?tab=settings&ok=1&msg=' + encodeURIComponent('Password admin diganti'));
  } else {
    res.redirect('/admin?tab=settings&msg=' + encodeURIComponent('Password minimal 6 karakter'));
  }
});

/* ------------------------------------------------------------------ */
/* 404 + error handling                                                */
/* ------------------------------------------------------------------ */

app.use((req, res) => {
  if (wantsJson(req) || req.path.startsWith('/api/')) return res.status(404).json({ success: false, message: 'Not found' });
  res.status(404).type('html').send(R.shell({
    active: '',
    content: '<div style="padding:60px 20px;text-align:center;color:var(--text-2);font-size:13px;">Halaman tidak ditemukan. <a href="/" style="color:var(--accent-bright);">Kembali ke beranda</a></div>'
  }));
});

app.use((err, req, res, next) => {
  console.error('[error]', err && err.message);
  if (res.headersSent) return next(err);
  if (wantsJson(req) || req.path.startsWith('/api/')) return res.status(500).json({ success: false, message: 'Server error' });
  res.status(500).type('html').send(R.shell({
    active: '',
    content: '<div style="padding:60px 20px;text-align:center;color:var(--text-2);font-size:13px;">Terjadi kesalahan. Coba lagi sebentar.</div>'
  }));
});

app.listen(PORT, () => {
  console.log('AGHA NL store running on http://localhost:' + PORT);
  console.log('Admin login: /admin  (username: admin, password: admin123 — ganti setelah login)');
});
