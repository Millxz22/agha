'use strict';

const crypto = require('crypto');
const store = require('./store');

const SESSION_DAYS = 30;

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k) return;
    try {
      out[k] = decodeURIComponent(v);
    } catch (e) {
      out[k] = v;
    }
  });
  return out;
}

function sign(payload) {
  const secret = store.get().settings.secret || 'dev-secret';
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function makeSessionToken(userId) {
  const exp = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  const payload = userId + '.' + exp;
  return payload + '.' + sign(payload);
}

function readSessionToken(token) {
  if (!token) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (sign(userId + '.' + exp) !== sig) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}

function aguCookie(user) {
  const payload = {
    n: user.username,
    a: user.isAdmin ? 1 : 0,
    r: user.isReseller ? 1 : 0,
    p: user.photo || ''
  };
  return encodeURIComponent(JSON.stringify(payload));
}

function setAuthCookies(req, res, user) {
  const token = makeSessionToken(user.id);
  res.setHeader('Set-Cookie', [
    'sid=' + encodeURIComponent(token) + '; Path=/; Max-Age=' + (SESSION_DAYS * 24 * 3600) + '; HttpOnly; SameSite=Lax',
    'agu=' + aguCookie(user) + '; Path=/; Max-Age=' + (SESSION_DAYS * 24 * 3600) + '; SameSite=Lax'
  ]);
}

function clearAuthCookies(res) {
  res.setHeader('Set-Cookie', [
    'sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
    'agu=; Path=/; Max-Age=0; SameSite=Lax'
  ]);
}

function getUser(req) {
  const cookies = parseCookies(req);
  const userId = readSessionToken(cookies.sid);
  if (!userId) return null;
  const user = store.findUserById(userId);
  return user || null;
}

module.exports = {
  parseCookies,
  setAuthCookies,
  clearAuthCookies,
  getUser
};
