'use strict';

const fs = require('fs');
const path = require('path');
const store = require('./store');

const VIEW_DIR = path.join(__dirname, '..', 'views');

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escAttr(v) {
  return esc(v).replace(/\n/g, ' ');
}

function money(n) {
  const num = Math.round(Number(n) || 0);
  return 'Rp ' + num.toLocaleString('id-ID');
}

function readView(name) {
  return fs.readFileSync(path.join(VIEW_DIR, name), 'utf8');
}

function brand(html) {
  const s = store.get().settings;
  let out = html;
  if (s.siteName && s.siteName !== 'AGHA NL') {
    out = out.split('AGHA NL').join(esc(s.siteName));
  }
  out = out.replace(/https:\/\/wa\.me\/6283849423882/g, 'https://wa.me/' + esc(s.wa || '6283849423882'));
  out = out.replace(/https:\/\/t\.me\/AghaNL/g, esc(s.telegram || 'https://t.me/AghaNL'));
  out = out.replace(/https:\/\/www\.instagram\.com\/agha\.nl12/g, esc(s.instagram || 'https://www.instagram.com/agha.nl12'));
  out = out.replace(/https:\/\/youtube\.com\/shorts\/EQBM--1dZ8o\?si=EcE0JZyYqx7BArH8/g, esc(s.youtube || 'https://youtube.com/'));
  return out;
}

function renderFile(name, vars) {
  let html = readView(name);
  const data = Object.assign({}, vars || {});
  for (const k of Object.keys(data)) {
    html = html.split('{{' + k + '}}').join(data[k]);
  }
  // strip any unreplaced placeholder so it never shows on the page
  html = html.replace(/\{\{[A-Z0-9_]+\}\}/g, '');
  return brand(html);
}

function nav(active) {
  const items = [
    ['/', 'BERANDA', 'home'],
    ['/invoice', 'CEK PESANAN', 'invoice'],
    ['/informasi', 'INFORMASI', 'informasi'],
    ['/reseller', 'RESELLER', 'reseller']
  ];
  return '<nav class="ag-nav" aria-label="Menu utama">\n' +
    items.map(([href, label, key]) =>
      '      <a href="' + href + '" class="' + (active === key ? 'active' : '') + '">' + label + '</a>'
    ).join('\n') +
    '\n    </nav>';
}

function shell(opts) {
  const o = opts || {};
  return renderFile('shell.html', {
    CONTENT: o.content || '',
    NAV: nav(o.active || ''),
    TITLE: esc(o.title || store.get().settings.siteName || 'AGHA NL'),
    HEAD_EXTRA: o.headExtra || '',
    BODY_END: o.bodyEnd || ''
  });
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

function resellerDiscount(user) {
  const s = store.get().settings;
  if (user && user.isReseller) return Number(s.resellerDiscount || 0);
  return 0;
}

function priceFor(user, basePrice) {
  const d = resellerDiscount(user);
  if (!d) return Number(basePrice) || 0;
  return Math.max(0, Math.round(Number(basePrice) * (100 - d) / 100));
}

function productStatus(p) {
  if (p.status === 'maint' || p.maintenance) return 'maint';
  if (p.status === 'out') return 'out';
  const hasStock = (p.durations || []).some(d => Number(d.s) > 0 || Number(d.k) === 1);
  if (!hasStock) return 'out';
  return 'online';
}

function statusText(status) {
  if (status === 'maint') return 'Maintenance';
  if (status === 'out') return 'Habis';
  return 'Tersedia';
}

function productCard(p) {
  const st = productStatus(p);
  const durCount = (p.durations || []).length;
  const prices = (p.durations || []).map(d => Number(d.p) || 0).filter(n => n > 0);
  const minPrice = prices.length ? Math.min.apply(null, prices) : 0;
  const name = p.name || '';
  const id = p.id;
  const img = p.image || '';

  let pill, buy;
  if (st === 'maint') {
    pill = '<span class="ag-pill-status maint" data-status><span class="ag-dot maint"></span> Maintenance</span>';
    buy = '<button type="button" class="fz-stock-btn" disabled><iconify-icon icon="mdi:wrench-outline"></iconify-icon> SEDANG MAINTENANCE</button>';
  } else if (st === 'out') {
    pill = '<span class="ag-pill-status out" data-status><span class="ag-dot" style="background:var(--red)"></span> Habis</span>';
    buy = '<button type="button" class="fz-stock-btn" data-stock-disabled="1" disabled><iconify-icon icon="mdi:block-helper"></iconify-icon> STOK HABIS</button>';
  } else {
    pill = '<span class="ag-pill-status online" data-status><span class="ag-dot"></span> Tersedia</span>';
    buy = '<button type="button" class="fz-stock-btn" data-stock-buy="1" onclick="agOpenBuy(\'' + escAttr(id) + '\')"><iconify-icon icon="mdi:cart"></iconify-icon> BELI SEKARANG</button>';
  }

  const dl = p.channel
    ? '<a class="ag-tag dl" href="' + escAttr(p.channel) + '" target="_blank" rel="noopener"><iconify-icon icon="mdi:download"></iconify-icon> UNDUH</a>'
    : '';

  return `
    <article class="ag-card" data-stock-product-id="${escAttr(id)}" data-name="${escAttr(name.toLowerCase())}" data-categories='${escAttr(JSON.stringify(p.categories || []))}'>
      <div class="ag-card-side">
        <a href="/?buy=${encodeURIComponent(id)}" onclick="agOpenBuy('${escAttr(id)}');return false;" class="ag-card-img" aria-label="${escAttr(name)}">
          ${img ? '<img src="' + escAttr(img) + '?w=240" alt="' + escAttr(name) + '" width="92" height="92" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">' : ''}
        </a>
        <span class="ag-tag dur"><iconify-icon icon="mdi:clock-outline"></iconify-icon> ${durCount} DURASI</span>
        ${dl}
      </div>
      <div class="ag-card-main">
        <div class="ag-card-top">
          <span class="ag-card-cat">${esc(p.category || '')}</span>
          <span class="ag-card-price">${money(minPrice)}</span>
        </div>
        <h3 class="ag-card-name">${esc(name)}</h3>
        <div class="ag-card-meta">
          <span><iconify-icon icon="mdi:cart-outline"></iconify-icon> ${esc(p.sold || '0+ terjual')}</span>
          ${pill}
        </div>
        <div class="ag-buy">
          ${buy}
        </div>
      </div>
    </article>`;
}

function starsHtml(rating) {
  const r = Math.round(Number(rating) || 0);
  let s = '';
  for (let i = 1; i <= 5; i++) s += '<span class="' + (i <= r ? 'on' : '') + '">★</span>';
  return s;
}

function reviewCard(r) {
  const initial = String(r.name || '?').charAt(0).toUpperCase();
  return `
      <div class="ag-review">
        <div class="ag-review-who">
          <span class="ag-avatar">${esc(initial)}</span>
          <div>
            <div class="ag-review-name">${esc(r.name)}</div>
            <div class="ag-verified"><iconify-icon icon="mdi:shield-check-outline"></iconify-icon> VERIFIED BUYER</div>
          </div>
          <span class="ag-review-time">${esc(r.time || '')}</span>
        </div>
        <p class="ag-review-text">&ldquo;${esc(r.text)}&rdquo;</p>
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="ag-stars">${starsHtml(r.rating)}</span>
          <span class="ag-review-prod">${esc(r.product || '')}</span>
        </div>
      </div>`;
}

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

function renderHome(user) {
  const db = store.get();
  const s = db.settings;
  const products = db.products.slice();

  const cards = products.map(productCard).join('\n');
  const cats = ['<button type="button" class="ag-chip active" data-pf="all">SEMUA</button>']
    .concat((db.categories || []).map(c =>
      '<button type="button" class="ag-chip" data-pf="' + escAttr(c.slug) + '">' + esc(c.label) + '</button>'))
    .join('\n      ');

  const reviews = (db.reviews || []).slice().reverse();
  const avg = reviews.length
    ? reviews.reduce((a, r) => a + (Number(r.rating) || 0), 0) / reviews.length
    : 0;
  const avgStr = avg.toFixed(1);
  const ratingStars = '<div class="ag-stars" aria-label="Rating ' + avgStr + '">' + starsHtml(avg) +
    ' <small style="color:var(--text-2);font-weight:800;">' + avgStr + '</small></div>';
  const reviewsTotal = '<div class="ag-reviews-total"><b>' + reviews.length + '</b><small>TOTAL ULASAN</small></div>';
  const reviewsHtml = reviews.map(reviewCard).join('\n');

  const banner = '<div class="ag-slide">\n          <img src="' + escAttr(s.banner || '') + '" srcset="' +
    escAttr(s.banner || '') + ' 640w, ' + escAttr(s.banner || '') + ' 1280w" sizes="(max-width: 1100px) 100vw, 1100px"\n' +
    '               alt="Promo 1" width="1280" height="560" fetchpriority="high" decoding="async" draggable="false">\n        </div>';

  const marqueeItem = '<span class="item"><span>' + esc(s.marquee || '') + '</span><iconify-icon icon="mdi:lightning-bolt"></iconify-icon></span>';
  const marquee = marqueeItem.repeat(4);

  const agProducts = {};
  products.forEach(p => {
    agProducts[p.id] = {
      n: p.name,
      m: productStatus(p) === 'maint' ? 1 : 0,
      c: p.channel || '',
      o: (p.durations || []).map(d => ({
        l: d.l,
        d: d.d,
        u: d.u || 'd',
        p: priceFor(user, d.p),
        s: Number(d.s) || 0,
        k: Number(d.k) || 0
      }))
    };
  });

  const agObj = { turnstileKey: '', hasCS: false, hasTG: !!(s.telegram || ''), tsReady: false };

  return renderFile('home.html', {
    PRODUCTS: cards,
    CATEGORIES: cats,
    REVIEWS: reviewsHtml,
    RATING_STARS: ratingStars,
    REVIEWS_TOTAL: reviewsTotal,
    BANNERS: banner,
    MARQUEE: marquee,
    HOWTO_URL: escAttr(s.youtube || '#'),
    AG_PRODUCTS: JSON.stringify(agProducts),
    AG_OBJ: JSON.stringify(agObj)
  });
}

/* ------------------------------------------------------------------ */
/* Order helpers                                                       */
/* ------------------------------------------------------------------ */

const ORDER_STATUS = {
  pending: { label: 'Menunggu Pembayaran', color: 'var(--amber)' },
  waiting: { label: 'Menunggu Konfirmasi', color: 'var(--blue)' },
  paid: { label: 'Berhasil', color: 'var(--green)' },
  cancelled: { label: 'Dibatalkan', color: 'var(--red)' }
};

function orderBadge(status) {
  const st = ORDER_STATUS[status] || ORDER_STATUS.pending;
  return '<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;' +
    'font-size:10.5px;font-weight:800;color:' + st.color + ';border:1px solid ' + st.color + '55;background:' + st.color + '18;">' +
    '<span style="width:6px;height:6px;border-radius:50%;background:' + st.color + ';"></span>' + st.label + '</span>';
}

function row(label, value, strong) {
  return '<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12px;">' +
    '<span style="color:var(--text-3);">' + esc(label) + '</span>' +
    '<span style="color:var(--text-1);font-weight:' + (strong ? '800' : '600') + ';text-align:right;word-break:break-word;">' + value + '</span></div>';
}

function expiryDate(order) {
  if (!order || !order.paidAt) return '';
  const days = Number(order.durationDays) || 0;
  if (!days) return '';
  return new Date(order.paidAt + days * 24 * 3600 * 1000).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function invoiceResult(order) {
  if (!order) return '';
  const o = order;
  let html = '<div class="p-4 rounded-lg" style="background:var(--bg-section);border:1px solid var(--border);">';
  html += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">';
  html += '<div><div style="font-size:10.5px;color:var(--text-3);">Kode Pesanan</div>' +
    '<div style="font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:15px;color:var(--accent-bright);">' + esc(o.code) + '</div></div>';
  html += orderBadge(o.status);
  html += '</div>';
  html += row('Produk', esc(o.productName || '-'));
  if (o.durationLabel) html += row('Durasi', esc(o.durationLabel));
  html += row('Jumlah', 'x' + (Number(o.qty) || 1));
  if (o.discount) html += row('Diskon', '- ' + money(o.discount));
  html += row('Total', money(o.total || 0), true);
  if (o.customerName) html += row('Nama', esc(o.customerName));
  if (o.wa) html += row('WhatsApp', esc(o.wa));
  html += row('Dibuat', new Date(o.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }));
  if (o.paidAt) html += row('Dibayar', new Date(o.paidAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }));

  if (o.status === 'paid' && o.key) {
    html += '<div style="margin-top:12px;padding:10px;border-radius:10px;background:var(--bg-hover);border:1px dashed var(--accent-50);">' +
      '<div style="font-size:10.5px;color:var(--text-3);margin-bottom:4px;">KEY / KODE PRODUK</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
      '<code style="font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:14px;color:var(--accent-bright);word-break:break-all;">' + esc(o.key) + '</code>' +
      '<button type="button" onclick="navigator.clipboard&&navigator.clipboard.writeText(\'' + escAttr(o.key) + '\');this.textContent=\'Copied\'" class="ag-copy" style="margin-top:0;white-space:nowrap;">Salin</button>' +
      '</div></div>';
    if (o.durationDays) {
      html += '<div style="margin-top:8px;font-size:11px;color:var(--text-3);">Masa aktif sampai: <b style="color:var(--text-1);">' + esc(expiryDate(o)) + '</b></div>';
    }
  } else if (o.status === 'pending' && o.refId) {
    html += '<a href="/pay/' + encodeURIComponent(o.refId) + '" class="btn-primary" style="display:block;text-align:center;margin-top:12px;border-radius:10px;text-decoration:none;font-size:12.5px;font-weight:800;">Lanjut ke Pembayaran</a>';
  } else if (o.status === 'waiting') {
    html += '<div style="margin-top:10px;font-size:11px;color:var(--blue);">Pembayaran kamu sedang dicek admin. Cek halaman ini lagi beberapa saat lagi.</div>';
  }
  html += '</div>';
  return html;
}

function renderInvoicePage(code, user) {
  let result = '';
  if (code) {
    const o = store.get().orders.find(x => String(x.code).toUpperCase() === String(code).trim().toUpperCase());
    result = o
      ? invoiceResult(o)
      : '<div class="p-4 rounded-lg" style="background:var(--bg-section);border:1px solid var(--border);">' +
        '<span class="text-xs text-red-400">Kode pesanan tidak ditemukan</span></div>';
  }
  return renderFile('invoice.html', { RESULT: result });
}

module.exports = {
  esc,
  escAttr,
  money,
  renderFile,
  readView,
  brand,
  nav,
  shell,
  resellerDiscount,
  priceFor,
  productStatus,
  statusText,
  productCard,
  starsHtml,
  renderHome,
  invoiceResult,
  renderInvoicePage,
  orderBadge,
  orderStatus: ORDER_STATUS,
  expiryDate
};
