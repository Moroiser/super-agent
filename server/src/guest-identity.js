import { randomBytes } from 'node:crypto';
import { digest, reject } from './core.js';
import { now } from './database.js';
import { allowedRequestOrigins } from './instance-config.js';

export const GUEST_COOKIE = 'sa_guest';
export const GUEST_TTL_MS = 180 * 86400_000;
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: GUEST_TTL_MS };

export function guestCookie(req) {
  const parts = (req.get('cookie') || '').split(';').map(x => x.trim());
  const value = parts.find(x => x.startsWith(GUEST_COOKIE + '='))?.slice(GUEST_COOKIE.length + 1);
  return /^[a-f0-9]{64}$/.test(value || '') ? value : null;
}
export function requireGuestOrigin(req) {
  const origin = req.get('origin');
  if (!origin || !allowedRequestOrigins.includes(origin)) reject('此操作需要本站页面发起', 403);
}
export function refreshGuest(c, req, res, row, token) {
  // Internal Nginx auth_request cannot forward Set-Cookie to the browser.
  if (/^\/native\/[^/]+\/authorize$/.test(req.path)) return;
  const last = Date.parse(row.last_active_at || row.created_at) || 0;
  if (Date.now() - last < 86400_000) return;
  c.run('UPDATE people SET last_active_at=? WHERE id=? AND is_guest=1', now(), row.id);
  c.run('UPDATE sessions SET expires_at=? WHERE token_hash=?', new Date(Date.now() + GUEST_TTL_MS).toISOString(), row.token_hash);
  res.cookie(GUEST_COOKIE, token, cookieOptions);
}
export function issueGuest(c, req, res) {
  requireGuestOrigin(req);
  if (req.user && !req.user.is_guest) return res.json({success:true,isGuest:false});
  if (req.user?.is_guest) {
    c.run('UPDATE people SET last_active_at=? WHERE id=?', now(), req.user.id);
    c.run('UPDATE sessions SET expires_at=? WHERE token_hash=?', new Date(Date.now() + GUEST_TTL_MS).toISOString(), req.sessionHash);
    res.cookie(GUEST_COOKIE, req.sessionToken, cookieOptions);
    return res.json({success:true,isGuest:true});
  }
  const token = randomBytes(32).toString('hex');
  const userId = c.atomic(() => {
    const username = 'guest-' + randomBytes(16).toString('hex');
    const result = c.run('INSERT INTO people(username,password_hash,is_guest,last_active_at,created_at) VALUES(?,?,?,?,?)', username, '!', 1, now(), now());
    const id = Number(result.lastInsertRowid);
    c.run('INSERT INTO sessions(token_hash,user_id,device,expires_at,created_at) VALUES(?,?,?,?,?)', digest(token), id, 'guest', new Date(Date.now() + GUEST_TTL_MS).toISOString(), now());
    return id;
  });
  res.cookie(GUEST_COOKIE, token, cookieOptions);
  return res.status(201).json({success:true,isGuest:true,id:userId});
}
