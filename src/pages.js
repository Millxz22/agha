'use strict';

const store = require('./store');
const R = require('./render');

const esc = R.esc;
const money = R.money;

const BASE_CSS = `
<style>
  .pg-wrap{width:min(100%,1060px);margin:0 auto;padding:clamp(16px,4vw,28px);}
  .pg-title{font-size:clamp(20px,4.5vw,26px);font-weight:900;color:var(--text-1);letter-spacing:-.01em;}
  .pg-sub{font-size:12.5px;color:var(--text-3);margin-top:4px;}
  .pg-card{background:var(--bg-card);border:1px solid var(--border);border-radius:14px;padding:18px;}
  .pg-card + .pg-card{margin-top:14px;}
  .pg-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));margin-top:16px;}
  .pg-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px dashed var(--border);font-size:12.5px;}
  .pg-row:last-child{border-bottom:none;}
  .pg-label{color:var(--text-3);}
  .pg-val{color:var(--text-1);font-weight:700;text-align:right;word-break:break-word;}
  .pg-input, .pg-select, .pg-textarea{width:100%;padding:10px 12px;border-radius:10px;background:var(--bg-section);border:1px solid var(--border-md);color:var(--text-1);font-size:12.5px;font-family:inherit;}
  .pg-textarea{min-height:110px;resize:vertical;font-family:ui-monospace,Menlo,monospace;font-size:11.5px;line-height:1.5;}
  .pg-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 16px;border-radius:10px;background:var(--grad);color:#fff;font-weight:800;font-size:12.5px;border:none;cursor:pointer;text-decoration:none;}
  .pg-btn.ghost{background:transparent;border:1px solid var(--border-md);color:var(--text-1);}
  .pg-btn.danger{background:transparent;border:1px solid rgba(239,68,68,.5);color:#f87171;}
  .pg-btn.sm{padding:6px 10px;font-size:11px;border-radius:8px;}
  .pg-btn:disabled{opacity:.5;cursor:not-allowed;}
  .pg-field{margin-bottom:12px;}
  .pg-field label{display:block;font-size:11px;font-weight:800;color:var(--text-2);margin-bottom:5px;letter-spacing:.02em;}
  .pg-table-wrap{overflow-x:auto;}
  .pg-table{width:100%;border-collapse:collapse;font-size:12px;min-width:560px;}
  .pg-table th{text-align:left;color:var(--text-3);font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;padding:8px 6px;border-bottom:1px solid var(--border);white-space:nowrap;}
  .pg-table td{padding:9px 6px;border-bottom:1px dashed var(--border);color:var(--text-1);vertical-align:top;}
  .pg-tabs{display:flex;gap:8px;overflow-x:auto;margin:16px 0;padding-bottom:2px;scrollbar-width:none;}
  .pg-tab{padding:9px 14px;border-radius:10px;font-size:12px;font-weight:800;color:var(--text-2);border:1px solid var(--border);text-decoration:none;white-space:nowrap;background:var(--bg-card);}
  .pg-tab.on{background:var(--grad);color:#fff;border-color:transparent;}
  .pg-muted{color:var(--text-3);font-size:11.5px;}
  .pg-err{padding:10px 12px;border-radius:10px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4);color:#f87171;font-size:12px;margin-bottom:12px;}
  .pg-ok{padding:10px 12px;border-radius:10px;background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.4);color:#4ade80;font-size:12px;margin-bottom:12px;}
  .pg-badge{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:800;}
</style>`;

function msgBlock(msg, ok) {
  if (!msg) return '';
  return '<div class="' + (ok ? 'pg-ok' : 'pg-err') + '">' + esc(msg) + '</div>';
}

/* ---------------------------------------------------------------- */
/* Dashboard                                                         */
/* ---------------------------------------------------------------- */

function dashboardPage(user, opts) {
  const o = opts || {};
  const db = store.get();
  const orders = db.orders
    .filter(x => x.userId === user.id || (user.wa && x.wa === user.wa))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 50);

  const avatar = user.photo
    ? '<img src="' + esc(user.photo) + '" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid var(--accent-50);">'
    : '<div style="width:64px;height:64px;border-radius:50%;background:var(--grad);color:#fff;font-weight:900;font-size:24px;display:flex;align-items:center;justify-content:center;">' +
      esc((user.username || '?').charAt(0).toUpperCase()) + '</div>';

  let orderRows = orders.map(x => {
    return '<tr>' +
      '<td style="font-family:ui-monospace,Menlo,monospace;font-weight:800;color:var(--accent-bright);">' + esc(x.code) + '</td>' +
      '<td>' + esc(x.productName) + (x.durationLabel ? '<div class="pg-muted">' + esc(x.durationLabel) + '</div>' : '') + '</td>' +
      '<td>' + money(x.total) + '</td>' +
      '<td>' + R.orderBadge(x.status) + '</td>' +
      '<td class="pg-muted">' + new Date(x.createdAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) + '</td>' +
      '<td>' + (x.status === 'paid'
        ? '<span class="pg-muted" style="font-family:ui-monospace,Menlo,monospace;word-break:break-all;">' + esc(x.key || '-') + '</span>'
        : (x.status === 'pending' ? '<a class="pg-btn sm" href="/pay/' + encodeURIComponent(x.refId) + '">Bayar</a>' : '-')) + '</td>' +
      '</tr>';
  }).join('');

  if (!orderRows) {
    orderRows = '<tr><td colspan="6" class="pg-muted" style="text-align:center;padding:18px;">Belum ada pesanan. <a href="/" style="color:var(--accent-bright);">Belanja sekarang</a></td></tr>';
  }

  const resellerBlock = user.isReseller
    ? '<div class="pg-val" style="color:#fbbf24;">RESELLER VIP</div>' +
      '<div class="pg-muted" style="margin-top:4px;">Kode: <b style="color:var(--text-1);">' + esc(user.resellerCode || '-') + '</b></div>'
    : '<div class="pg-val">Member Biasa</div>' +
      '<a class="pg-btn sm" href="/reseller" style="margin-top:8px;">Jadi Reseller VIP</a>';

  const content = `
${BASE_CSS}
<div class="pg-wrap">
  <h1 class="pg-title">Dashboard</h1>
  <p class="pg-sub">Halo, ${esc(user.username)} &middot; ${esc(user.wa || '')}</p>
  ${msgBlock(o.msg, o.ok)}

  <div class="pg-grid">
    <div class="pg-card" style="display:flex;gap:14px;align-items:center;">
      <div id="profilePhotoWrap" style="width:64px;height:64px;border-radius:50%;overflow:hidden;flex-shrink:0;">${avatar}</div>
      <div style="min-width:0;">
        <div style="font-size:14px;font-weight:900;color:var(--text-1);">${esc(user.username)}</div>
        <div class="pg-muted">${user.isAdmin ? 'Administrator' : (user.isReseller ? 'Reseller VIP' : 'Member')}</div>
        <input type="file" id="avatarInput" accept="image/jpeg,image/png,image/webp" style="display:none" onchange="uploadAvatar(this)">
        <button type="button" class="pg-btn sm ghost" style="margin-top:8px;" onclick="document.getElementById('avatarInput').click()">Ganti Foto</button>
      </div>
    </div>

    <div class="pg-card">
      <div class="pg-muted">Saldo</div>
      <div style="font-size:24px;font-weight:900;color:var(--text-1);margin:4px 0 6px;">${money(user.balance || 0)}</div>
      <div class="pg-muted">Saldo bisa dipakai bayar pesanan (tombol "BAYAR PAKAI SALDO" saat checkout). Top up saldo lewat admin via WhatsApp.</div>
    </div>

    <div class="pg-card">
      <div class="pg-muted">Status Member</div>
      ${resellerBlock}
    </div>
  </div>

  <div class="pg-card" style="margin-top:14px;">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <h2 style="font-size:14px;font-weight:900;color:var(--text-1);">Pesanan Saya</h2>
      <a class="pg-btn sm ghost" href="/invoice">Cek Pesanan</a>
    </div>
    <div class="pg-table-wrap">
      <table class="pg-table">
        <thead><tr><th>Kode</th><th>Produk</th><th>Total</th><th>Status</th><th>Waktu</th><th>Key / Aksi</th></tr></thead>
        <tbody>${orderRows}</tbody>
      </table>
    </div>
  </div>
</div>`;

  return R.shell({ active: '', content, title: 'Dashboard — ' + (db.settings.siteName || 'AGHA NL'), headExtra: '' });
}

/* ---------------------------------------------------------------- */
/* Pay page                                                          */
/* ---------------------------------------------------------------- */

function payPage(order) {
  const s = store.get().settings;
  const db = store.get();

  const qrisHtml = s.qris
    ? '<img src="' + esc(s.qris) + '" alt="QRIS" style="width:min(100%,260px);border-radius:14px;display:block;margin:0 auto;background:#fff;padding:8px;">'
    : '<div style="padding:18px;text-align:center;border:1px dashed var(--border-md);border-radius:12px;color:var(--text-3);font-size:12px;">QRIS belum diatur admin. Hubungi CS via WhatsApp untuk nomor pembayaran.</div>';

  const waLink = 'https://wa.me/' + (s.wa || '');

  let actionBlock;
  if (order.status === 'pending') {
    actionBlock = '<form method="POST" action="/pay/' + encodeURIComponent(order.refId) + '/confirm" style="margin-top:14px;">' +
      '<button type="submit" class="pg-btn" style="width:100%;padding:13px;">Saya Sudah Bayar</button>' +
      '</form>' +
      '<div class="pg-muted" style="margin-top:8px;text-align:center;">Setelah tekan tombol, admin akan cek mutasi dan mengirim key ke halaman invoice.</div>';
  } else if (order.status === 'waiting') {
    actionBlock = '<div class="pg-ok" style="margin-top:14px;text-align:center;">Pembayaran sedang dicek admin. Simpan kode pesanan kamu: <b>' + esc(order.code) + '</b></div>';
  } else if (order.status === 'paid') {
    actionBlock = '<div class="pg-ok" style="margin-top:14px;text-align:center;">Pembayaran berhasil! Key kamu: <b>' + esc(order.key || '-') + '</b></div>';
  } else {
    actionBlock = '<div class="pg-err" style="margin-top:14px;text-align:center;">Pesanan ini sudah dibatalkan.</div>';
  }

  const content = `
${BASE_CSS}
<div class="pg-wrap" style="max-width:640px;">
  <h1 class="pg-title">Pembayaran</h1>
  <p class="pg-sub">Selesaikan pembayaran sebelum batas waktu.</p>

  <div class="pg-card" style="margin-top:14px;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
      <div>
        <div class="pg-muted">Kode Pesanan</div>
        <div style="font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:16px;color:var(--accent-bright);">${esc(order.code)}</div>
      </div>
      ${R.orderBadge(order.status)}
    </div>
    <div class="pg-row"><span class="pg-label">Produk</span><span class="pg-val">${esc(order.productName)}</span></div>
    ${order.durationLabel ? '<div class="pg-row"><span class="pg-label">Durasi</span><span class="pg-val">' + esc(order.durationLabel) + '</span></div>' : ''}
    <div class="pg-row"><span class="pg-label">Jumlah</span><span class="pg-val">x${Number(order.qty) || 1}</span></div>
    ${order.discount ? '<div class="pg-row"><span class="pg-label">Diskon</span><span class="pg-val">- ' + money(order.discount) + '</span></div>' : ''}
    <div class="pg-row"><span class="pg-label">Total Bayar</span><span class="pg-val" style="font-size:18px;color:var(--accent-bright);">${money(order.total)}</span></div>
  </div>

  <div class="pg-card">
    <div class="pg-muted" style="margin-bottom:10px;">Scan QRIS berikut pakai e-wallet / m-banking apa saja:</div>
    ${qrisHtml}
    ${s.qrisNote ? '<div class="pg-muted" style="margin-top:10px;text-align:center;">' + esc(s.qrisNote) + '</div>' : ''}
    ${s.bankInfo ? '<div style="margin-top:12px;padding:10px;border-radius:10px;background:var(--bg-section);border:1px solid var(--border);font-size:12px;color:var(--text-2);white-space:pre-line;">' + esc(s.bankInfo) + '</div>' : ''}
    ${actionBlock}
  </div>

  <div class="pg-card">
    <div class="pg-label" style="font-size:11px;font-weight:800;color:var(--text-2);margin-bottom:8px;">CARA PEMBAYARAN</div>
    <ol style="margin:0;padding-left:18px;color:var(--text-2);font-size:12px;line-height:1.9;">
      <li>Scan QRIS di atas, bayar sesuai total <b>${money(order.total)}</b>.</li>
      <li>Tekan <b>Saya Sudah Bayar</b> setelah transfer.</li>
      <li>Admin cek pembayaran lalu kirim key ke halaman <a href="/invoice?code=${encodeURIComponent(order.code)}" style="color:var(--accent-bright);">Cek Pesanan</a>.</li>
    </ol>
    <div style="margin-top:10px;"><a href="/invoice?code=${encodeURIComponent(order.code)}" class="pg-btn sm ghost">Cek Status Pesanan</a></div>
  </div>
</div>`;
  return R.shell({ active: 'invoice', content, title: 'Pembayaran ' + order.code + ' — ' + (db.settings.siteName || 'AGHA NL') });
}

/* ---------------------------------------------------------------- */
/* Activate key                                                      */
/* ---------------------------------------------------------------- */

function activateKeyPage(user, opts) {
  const o = opts || {};
  const db = store.get();
  const content = `
${BASE_CSS}
<div class="pg-wrap" style="max-width:640px;">
  <h1 class="pg-title">Aktivasi Key</h1>
  <p class="pg-sub">Masukkan key yang kamu terima untuk cek status & masa aktifnya.</p>
  <div class="pg-card" style="margin-top:14px;">
    <form method="POST" action="/activate-key">
      <div class="pg-field">
        <label>KEY</label>
        <input class="pg-input" type="text" name="key" placeholder="AGNL-XXXX-XXXX-XXXX" required value="${esc(o.key || '')}" style="font-family:ui-monospace,Menlo,monospace;text-transform:uppercase;">
      </div>
      <button type="submit" class="pg-btn" style="width:100%;">Cek / Aktivasi</button>
    </form>
    ${o.result || ''}
  </div>
</div>`;
  return R.shell({ active: '', content, title: 'Aktivasi Key — ' + (db.settings.siteName || 'AGHA NL') });
}

function activateKeyResult(order, notFoundKey) {
  if (!order) {
    return '<div class="pg-err" style="margin-top:14px;">Key <b>' + esc(notFoundKey || '') + '</b> tidak ditemukan.</div>';
  }
  let html = '<div class="pg-card" style="margin-top:14px;">';
  html += '<div class="pg-row"><span class="pg-label">Key</span><span class="pg-val" style="font-family:ui-monospace,Menlo,monospace;">' + esc(order.key) + '</span></div>';
  html += '<div class="pg-row"><span class="pg-label">Produk</span><span class="pg-val">' + esc(order.productName) + '</span></div>';
  html += '<div class="pg-row"><span class="pg-label">Durasi</span><span class="pg-val">' + esc(order.durationLabel) + '</span></div>';
  html += '<div class="pg-row"><span class="pg-label">Status</span><span class="pg-val">' + (order.status === 'paid' ? 'Aktif' : 'Belum aktif') + '</span></div>';
  if (order.paidAt) html += '<div class="pg-row"><span class="pg-label">Aktif sejak</span><span class="pg-val">' + new Date(order.paidAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) + '</span></div>';
  if (order.durationDays) html += '<div class="pg-row"><span class="pg-label">Berakhir</span><span class="pg-val">' + esc(R.expiryDate(order)) + '</span></div>';
  html += '</div>';
  return html;
}

/* ---------------------------------------------------------------- */
/* Admin                                                             */
/* ---------------------------------------------------------------- */

function adminTabs(active) {
  const tabs = [
    ['overview', 'Ringkasan'],
    ['products', 'Produk'],
    ['orders', 'Pesanan'],
    ['users', 'Pengguna'],
    ['vouchers', 'Voucher'],
    ['reviews', 'Ulasan'],
    ['settings', 'Pengaturan']
  ];
  return '<div class="pg-tabs">' + tabs.map(([k, label]) =>
    '<a class="pg-tab' + (active === k ? ' on' : '') + '" href="/admin?tab=' + k + '">' + label + '</a>').join('') + '</div>';
}

function adminPage(user, opts) {
  const o = opts || {};
  const tab = o.tab || 'overview';
  const db = store.get();
  let body = '';

  if (tab === 'overview') {
    const paid = db.orders.filter(x => x.status === 'paid');
    const revenue = paid.reduce((a, x) => a + (Number(x.total) || 0), 0);
    const waiting = db.orders.filter(x => x.status === 'waiting').length;
    const pending = db.orders.filter(x => x.status === 'pending').length;
    const recent = db.orders.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 12);

    body = '<div class="pg-grid">' +
      statCard('Total Pesanan', db.orders.length) +
      statCard('Sudah Dibayar', paid.length) +
      statCard('Menunggu Konfirmasi', waiting) +
      statCard('Belum Dibayar', pending) +
      statCard('Pendapatan', money(revenue)) +
      statCard('Pengguna', db.users.length) +
      '</div>' +
      '<div class="pg-card" style="margin-top:14px;"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:10px;">Pesanan Terbaru</h2><div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Kode</th><th>Produk</th><th>Pembeli</th><th>Total</th><th>Status</th></tr></thead><tbody>' +
      (recent.map(x => '<tr><td style="font-family:ui-monospace,Menlo,monospace;color:var(--accent-bright);">' + esc(x.code) + '</td><td>' + esc(x.productName) + '</td><td>' + esc(x.customerName || '-') + '<div class="pg-muted">' + esc(x.wa || '') + '</div></td><td>' + money(x.total) + '</td><td>' + R.orderBadge(x.status) + '</td></tr>').join('') || '<tr><td colspan="5" class="pg-muted" style="text-align:center;">Belum ada pesanan</td></tr>') +
      '</tbody></table></div></div>';
  }

  if (tab === 'products') {
    if (o.editProduct) {
      const p = o.editProduct;
      const durText = (p.durations || []).map(d => [d.l, d.d == null ? '' : d.d, d.u || 'd', d.p, d.s == null ? 20 : d.s, d.k || 0].join('|')).join('\n');
      body = '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:12px;">' + (p.id ? 'Edit Produk' : 'Tambah Produk') + '</h2>' +
        '<form method="POST" action="/admin/product/save" enctype="multipart/form-data">' +
        '<input type="hidden" name="id" value="' + esc(p.id || '') + '">' +
        '<div class="pg-field"><label>Nama Produk</label><input class="pg-input" name="name" required value="' + esc(p.name || '') + '"></div>' +
        '<div class="pg-field"><label>Kategori (label kartu)</label><input class="pg-input" name="category" value="' + esc(p.category || '') + '"></div>' +
        '<div class="pg-field"><label>Filter kategori (pisah koma, slug)</label><input class="pg-input" name="categories" value="' + esc((p.categories || []).join(',')) + '"></div>' +
        '<div class="pg-field"><label>Status</label><select class="pg-select" name="status">' +
        ['online', 'maint', 'out'].map(v => '<option value="' + v + '"' + (p.status === v ? ' selected' : '') + '>' + (v === 'online' ? 'Tersedia' : v === 'maint' ? 'Maintenance' : 'Stok Habis') + '</option>').join('') +
        '</select></div>' +
        '<div class="pg-field"><label>Link Channel / WhatsApp (opsional, tombol UNDUH)</label><input class="pg-input" name="channel" value="' + esc(p.channel || '') + '"></div>' +
        '<div class="pg-field"><label>Terjual (contoh: 2.911+ terjual)</label><input class="pg-input" name="sold" value="' + esc(p.sold || '') + '"></div>' +
        '<div class="pg-field"><label>Gambar (URL path atau upload)</label><input class="pg-input" name="image" value="' + esc(p.image || '') + '"><input type="file" name="imageFile" accept="image/*" style="margin-top:6px;font-size:11px;color:var(--text-3);"></div>' +
        '<div class="pg-field"><label>Durasi — satu baris satu paket: label|d|u|harga|stok|k</label><textarea class="pg-textarea" name="durations">' + esc(durText) + '</textarea><div class="pg-muted" style="margin-top:4px;">u = h (jam) / d (hari) · k = 1 artinya "Cek stok", 0 = stok terbatas</div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="pg-btn" type="submit">Simpan</button><a class="pg-btn ghost" href="/admin?tab=products">Batal</a></div>' +
        '</form></div>';
    } else {
      body = '<div class="pg-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);">Produk (' + db.products.length + ')</h2><a class="pg-btn sm" href="/admin?tab=products&edit=new">+ Tambah Produk</a></div>' +
        '<div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Produk</th><th>Kategori</th><th>Harga Min</th><th>Durasi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        db.products.map(p => {
          const prices = (p.durations || []).map(d => Number(d.p) || 0);
          const min = prices.length ? Math.min.apply(null, prices) : 0;
          const st = R.productStatus(p);
          return '<tr><td><b>' + esc(p.name) + '</b></td><td class="pg-muted">' + esc(p.category) + '</td><td>' + money(min) + '</td><td>' + (p.durations || []).length + '</td><td>' + esc(R.statusText(st)) + '</td>' +
            '<td style="white-space:nowrap;"><a class="pg-btn sm ghost" href="/admin?tab=products&edit=' + encodeURIComponent(p.id) + '">Edit</a> ' +
            '<form method="POST" action="/admin/product/delete" style="display:inline;" onsubmit="return confirm(\'Hapus produk ini?\')"><input type="hidden" name="id" value="' + esc(p.id) + '"><button class="pg-btn sm danger" type="submit">Hapus</button></form></td></tr>';
        }).join('') +
        '</tbody></table></div></div>';
    }
  }

  if (tab === 'orders') {
    const filter = o.filter || '';
    let list = db.orders.slice().sort((a, b) => b.createdAt - a.createdAt);
    if (filter) list = list.filter(x => x.status === filter);
    body = '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:10px;">Pesanan</h2>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">' +
      ['', 'pending', 'waiting', 'paid', 'cancelled'].map(f => '<a class="pg-tab' + (filter === f ? ' on' : '') + '" href="/admin?tab=orders' + (f ? '&status=' + f : '') + '">' + (f ? (R.orderStatus[f] || {}).label : 'Semua') + '</a>').join('') +
      '</div><div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Kode</th><th>Produk</th><th>Pembeli</th><th>Total</th><th>Status</th><th>Key</th><th></th></tr></thead><tbody>' +
      (list.map(x => '<tr><td style="font-family:ui-monospace,Menlo,monospace;color:var(--accent-bright);">' + esc(x.code) + '<div class="pg-muted">' + new Date(x.createdAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) + '</div></td>' +
        '<td>' + esc(x.productName) + '<div class="pg-muted">' + esc(x.durationLabel || '') + '</div></td>' +
        '<td>' + esc(x.customerName || '-') + '<div class="pg-muted">' + esc(x.wa || '') + '</div></td>' +
        '<td>' + money(x.total) + '</td>' +
        '<td><form method="POST" action="/admin/order/save" style="display:flex;flex-direction:column;gap:6px;min-width:150px;">' +
        '<input type="hidden" name="id" value="' + esc(x.id) + '">' +
        '<select class="pg-select" name="status">' + ['pending', 'waiting', 'paid', 'cancelled'].map(s2 => '<option value="' + s2 + '"' + (x.status === s2 ? ' selected' : '') + '>' + (R.orderStatus[s2] || {}).label + '</option>').join('') + '</select>' +
        '<input class="pg-input" name="key" placeholder="Key (auto kalau kosong)" value="' + esc(x.key || '') + '" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;">' +
        '<button class="pg-btn sm" type="submit">Simpan</button></form></td>' +
        '<td>' + (x.key ? '<span class="pg-muted" style="font-family:ui-monospace,Menlo,monospace;word-break:break-all;">' + esc(x.key) + '</span>' : '<span class="pg-muted">-</span>') + '</td>' +
        '<td><a class="pg-btn sm ghost" href="/invoice?code=' + encodeURIComponent(x.code) + '">Lihat</a></td></tr>').join('') ||
        '<tr><td colspan="7" class="pg-muted" style="text-align:center;padding:18px;">Belum ada pesanan</td></tr>') +
      '</tbody></table></div></div>';
  }

  if (tab === 'users') {
    body = '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:10px;">Pengguna (' + db.users.length + ')</h2>' +
      '<div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Username</th><th>WhatsApp</th><th>Saldo</th><th>Reseller</th><th>Admin</th><th></th></tr></thead><tbody>' +
      db.users.map(u => '<tr><td><b>' + esc(u.username) + '</b>' + (u.resellerCode ? '<div class="pg-muted">' + esc(u.resellerCode) + '</div>' : '') + '</td>' +
        '<td class="pg-muted">' + esc(u.wa || '-') + '</td>' +
        '<td><form method="POST" action="/admin/user/save" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"><input type="hidden" name="id" value="' + esc(u.id) + '">' +
        '<input class="pg-input" name="balance" value="' + Number(u.balance || 0) + '" style="width:90px;">' +
        '<label class="pg-muted"><input type="checkbox" name="isReseller" ' + (u.isReseller ? 'checked' : '') + '> VIP</label>' +
        '<label class="pg-muted"><input type="checkbox" name="isAdmin" ' + (u.isAdmin ? 'checked' : '') + '> Admin</label>' +
        '<button class="pg-btn sm" type="submit">Simpan</button></form></td>' +
        '<td>' + (u.isReseller ? 'VIP' : '-') + '</td><td>' + (u.isAdmin ? 'Ya' : '-') + '</td><td>' + new Date(u.createdAt || Date.now()).toLocaleDateString('id-ID') + '</td></tr>').join('') +
      '</tbody></table></div></div>';
  }

  if (tab === 'vouchers') {
    body = '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:10px;">Voucher</h2>' +
      '<form method="POST" action="/admin/voucher/save" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:14px;">' +
      '<div class="pg-field" style="margin:0;"><label>Kode</label><input class="pg-input" name="code" required style="text-transform:uppercase;width:150px;"></div>' +
      '<div class="pg-field" style="margin:0;"><label>Tipe</label><select class="pg-select" name="type" style="width:120px;"><option value="percent">Persen (%)</option><option value="fixed">Rupiah</option></select></div>' +
      '<div class="pg-field" style="margin:0;"><label>Nilai</label><input class="pg-input" name="value" type="number" required style="width:110px;"></div>' +
      '<div class="pg-field" style="margin:0;"><label>Min. Belanja</label><input class="pg-input" name="min" type="number" value="0" style="width:120px;"></div>' +
      '<button class="pg-btn" type="submit">Tambah</button></form>' +
      '<div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Kode</th><th>Tipe</th><th>Nilai</th><th>Min</th><th>Status</th><th></th></tr></thead><tbody>' +
      (db.vouchers.map(v => '<tr><td><b>' + esc(v.code) + '</b></td><td>' + (v.type === 'percent' ? 'Persen' : 'Rupiah') + '</td><td>' + esc(v.value) + '</td><td>' + money(v.min || 0) + '</td><td>' + (v.active ? 'Aktif' : 'Nonaktif') + '</td>' +
        '<td><form method="POST" action="/admin/voucher/delete" style="display:inline;"><input type="hidden" name="code" value="' + esc(v.code) + '"><button class="pg-btn sm danger" type="submit">Hapus</button></form></td></tr>').join('') ||
        '<tr><td colspan="6" class="pg-muted" style="text-align:center;">Belum ada voucher</td></tr>') +
      '</tbody></table></div></div>';
  }

  if (tab === 'reviews') {
    body = '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:10px;">Ulasan Pembeli</h2>' +
      '<form method="POST" action="/admin/review/save" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:14px;">' +
      '<div class="pg-field" style="margin:0;"><label>Nama</label><input class="pg-input" name="name" required style="width:130px;"></div>' +
      '<div class="pg-field" style="margin:0;"><label>Rating (1-5)</label><input class="pg-input" name="rating" type="number" min="1" max="5" value="5" style="width:90px;"></div>' +
      '<div class="pg-field" style="margin:0;"><label>Produk</label><input class="pg-input" name="product" style="width:160px;"></div>' +
      '<div class="pg-field" style="margin:0;flex:1;min-width:180px;"><label>Ulasan</label><input class="pg-input" name="text" required></div>' +
      '<button class="pg-btn" type="submit">Tambah</button></form>' +
      '<div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Nama</th><th>Rating</th><th>Produk</th><th>Ulasan</th><th></th></tr></thead><tbody>' +
      db.reviews.map(r => '<tr><td><b>' + esc(r.name) + '</b></td><td>' + (Number(r.rating) || 0) + '★</td><td class="pg-muted">' + esc(r.product || '') + '</td><td>' + esc(r.text) + '</td>' +
        '<td><form method="POST" action="/admin/review/delete" style="display:inline;"><input type="hidden" name="id" value="' + esc(r.id) + '"><button class="pg-btn sm danger" type="submit">Hapus</button></form></td></tr>').join('') +
      '</tbody></table></div></div>';
  }

  if (tab === 'settings') {
    const s = db.settings;
    body = '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:12px;">Pengaturan Situs</h2>' +
      '<form method="POST" action="/admin/settings/save" enctype="multipart/form-data">' +
      field('Nama Situs', 'siteName', s.siteName) +
      field('Tagline / Deskripsi', 'tagline', s.tagline) +
      field('Nomor WhatsApp (62xxx)', 'wa', s.wa) +
      field('Link Telegram', 'telegram', s.telegram) +
      field('Link Instagram', 'instagram', s.instagram) +
      field('Link YouTube (Cara Beli)', 'youtube', s.youtube) +
      field('Teks Marquee', 'marquee', s.marquee) +
      field('Gambar Banner (URL)', 'banner', s.banner) +
      '<div class="pg-field"><label>Upload Banner</label><input type="file" name="bannerFile" accept="image/*" style="font-size:11px;color:var(--text-3);"></div>' +
      field('QRIS (URL)', 'qris', s.qris) +
      '<div class="pg-field"><label>Upload Gambar QRIS</label><input type="file" name="qrisFile" accept="image/*" style="font-size:11px;color:var(--text-3);"></div>' +
      '<div class="pg-field"><label>Catatan QRIS</label><textarea class="pg-textarea" name="qrisNote" style="min-height:60px;font-family:inherit;font-size:12.5px;">' + esc(s.qrisNote || '') + '</textarea></div>' +
      '<div class="pg-field"><label>Info Bank / E-Wallet (opsional)</label><textarea class="pg-textarea" name="bankInfo" style="min-height:70px;font-family:inherit;font-size:12.5px;">' + esc(s.bankInfo || '') + '</textarea></div>' +
      '<div class="pg-field"><label>Harga Reseller VIP</label><input class="pg-input" type="number" name="resellerPrice" value="' + Number(s.resellerPrice || 0) + '"></div>' +
      '<div class="pg-field"><label>Diskon Reseller (%)</label><input class="pg-input" type="number" name="resellerDiscount" value="' + Number(s.resellerDiscount || 0) + '"></div>' +
      '<button class="pg-btn" type="submit">Simpan Pengaturan</button></form></div>' +

      '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:12px;">Kategori Filter</h2>' +
      '<form method="POST" action="/admin/category/add" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:12px;">' +
      '<div class="pg-field" style="margin:0;"><label>Slug</label><input class="pg-input" name="slug" required style="width:140px;"></div>' +
      '<div class="pg-field" style="margin:0;"><label>Label</label><input class="pg-input" name="label" required style="width:180px;"></div>' +
      '<button class="pg-btn" type="submit">Tambah Kategori</button></form>' +
      '<div class="pg-table-wrap"><table class="pg-table"><thead><tr><th>Slug</th><th>Label</th><th></th></tr></thead><tbody>' +
      db.categories.map(c => '<tr><td>' + esc(c.slug) + '</td><td>' + esc(c.label) + '</td><td><form method="POST" action="/admin/category/delete" style="display:inline;"><input type="hidden" name="slug" value="' + esc(c.slug) + '"><button class="pg-btn sm danger" type="submit">Hapus</button></form></td></tr>').join('') +
      '</tbody></table></div></div>' +

      '<div class="pg-card"><h2 style="font-size:14px;font-weight:900;color:var(--text-1);margin-bottom:12px;">Akun Admin</h2>' +
      '<form method="POST" action="/admin/password">' +
      '<div class="pg-field"><label>Password Baru untuk ' + esc(user.username) + '</label><input class="pg-input" type="password" name="password" minlength="6" required></div>' +
      '<button class="pg-btn" type="submit">Ganti Password</button></form></div>';
  }

  const content = `
${BASE_CSS}
<div class="pg-wrap">
  <h1 class="pg-title">Admin Panel</h1>
  <p class="pg-sub">Masuk sebagai ${esc(user.username)} &middot; ${esc(db.settings.siteName || 'AGHA NL')}</p>
  ${msgBlock(o.msg, o.ok)}
  ${adminTabs(tab)}
  ${body}
</div>`;
  return R.shell({ active: '', content, title: 'Admin Panel — ' + (db.settings.siteName || 'AGHA NL') });
}

function statCard(label, value) {
  return '<div class="pg-card"><div class="pg-muted">' + esc(label) + '</div>' +
    '<div style="font-size:22px;font-weight:900;color:var(--text-1);margin-top:6px;">' + esc(value) + '</div></div>';
}

function field(label, name, value) {
  return '<div class="pg-field"><label>' + esc(label) + '</label><input class="pg-input" name="' + esc(name) + '" value="' + esc(value || '') + '"></div>';
}

module.exports = {
  BASE_CSS,
  dashboardPage,
  payPage,
  activateKeyPage,
  activateKeyResult,
  adminPage
};
