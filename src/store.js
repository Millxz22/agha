'use strict';

/**
 * Simple JSON file store. No external database needed, easy to self-host.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(DATA_DIR, 'seed.json');

let db = null;

function uid() {
  return crypto.randomUUID();
}

function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  try {
    const h = crypto.scryptSync(String(password), salt, 32).toString('hex');
    const a = Buffer.from(h, 'hex');
    const b = Buffer.from(String(hash), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (e) {
    return false;
  }
}

function init() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } else {
    const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
    db = seed;
    db.users = db.users || [];
    db.orders = db.orders || [];
    db.vouchers = db.vouchers || [];
    db.reviews = db.reviews || [];
    db.products = db.products || [];
    db.categories = db.categories || [];
    if (!db.settings.secret) {
      db.settings.secret = crypto.randomBytes(32).toString('hex');
    }
    // Default admin account: admin / admin123 (change it from the admin panel!)
    const { salt, hash } = hashPassword('admin123');
    db.users.push({
      id: uid(),
      username: 'admin',
      wa: '',
      salt,
      hash,
      isAdmin: true,
      isReseller: false,
      resellerCode: '',
      balance: 0,
      photo: '',
      createdAt: Date.now()
    });
    save();
  }
  if (!db.settings.secret) {
    db.settings.secret = crypto.randomBytes(32).toString('hex');
    save();
  }
  return db;
}

function get() {
  if (!db) init();
  return db;
}

function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

function findUserById(id) {
  return get().users.find(u => u.id === id) || null;
}

function findUserByUsername(username) {
  const lc = String(username || '').trim().toLowerCase();
  return get().users.find(u => String(u.username).toLowerCase() === lc) || null;
}

function uniqueResellerCode(username) {
  const base = String(username || 'VIP').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) || 'VIP';
  let code;
  let tries = 0;
  do {
    code = 'RS-' + base + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    tries++;
  } while (tries < 50 && get().users.some(u => u.resellerCode === code));
  return code;
}

function newOrderCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function block(n) {
    let s = '';
    for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }
  let code;
  let tries = 0;
  do {
    code = 'FX-' + block(4) + '-' + block(4);
    tries++;
  } while (tries < 100 && get().orders.some(o => o.code === code));
  return code;
}

function newKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function block(n) {
    let s = '';
    for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }
  return 'AGNL-' + block(4) + '-' + block(4) + '-' + block(4);
}

module.exports = {
  init,
  get,
  save,
  uid,
  hashPassword,
  verifyPassword,
  findUserById,
  findUserByUsername,
  uniqueResellerCode,
  newOrderCode,
  newKey
};
