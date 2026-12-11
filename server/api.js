import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { records } from './database.js';
import { parsePreferences, parseReport, parseSettings, uuid } from './validation.js';

const derive = promisify(scrypt);
const maxAge = 7 * 24 * 60 * 60;
const cookieName = 'neuron_session';
const hashToken = token => createHash('sha256').update(token).digest('hex');
const cookie = (token, age, secure) =>
  `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function send(response, status, value, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  }).end(JSON.stringify(value));
}
function requireOrigin(request) {
  const origin = request.headers.origin;
  const protocol = request.socket.encrypted ? 'https://' : 'http://';
  if (!origin || origin !== protocol + request.headers.host || request.headers['sec-fetch-site'] === 'cross-site') {
    throw new ApiError(403, '请从当前应用页面提交请求。');
  }
}
async function json(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new ApiError(415, '需要 JSON 请求。');
  }
  let size = 0;
  let oversized = false;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 2_000_000) {
      oversized = true;
      continue;
    }
    chunks.push(chunk);
  }
  if (oversized) throw new ApiError(413, '请求过大。');
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ApiError(400, '请求格式错误。'); }
}

export function createApi(db) {
  const data = records(db);
  const userByName = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?');
  const insertUser = db.prepare('INSERT INTO users VALUES (?, ?, ?)');
  const insertSession = db.prepare('INSERT INTO sessions VALUES (?, ?, ?)');
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const pruneSessions = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const getSession = db.prepare(`
    SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `);
  const rate = new Map();
  let activeDerivations = 0;
  const dummySalt = randomBytes(16).toString('hex');

  async function authenticate(request, response, register, currentHash) {
    const { username, password } = await json(request) ?? {};
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,30}$/.test(username) ||
      typeof password !== 'string' || Buffer.byteLength(password) < 10 || Buffer.byteLength(password) > 128) {
      throw new ApiError(400, '用户名须为 3–30 个英文字母、数字或下划线，密码须为 10–128 字节。');
    }
    const now = Date.now();
    const ip = request.socket.remoteAddress;
    for (const [key, record] of rate) if (record.until <= now) rate.delete(key);
    const record = rate.get(ip) ?? { count: 0, until: now + 60_000 };
    if (record.count >= 20 || activeDerivations >= 4) throw new ApiError(429, '请求较多，请稍后重试。');
    record.count++;
    rate.set(ip, record);

    const normalized = username.toLowerCase();
    const former = userByName.get(normalized);
    const [salt, stored] = register ? [randomBytes(16).toString('hex'), null]
      : former?.password_hash.split(':') ?? [dummySalt, null];
    activeDerivations++;
    let key;
    try {
      key = await derive(password, salt, 64, { N: 32768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 });
    } finally { activeDerivations--; }
    if (!register && (!stored || !timingSafeEqual(key, Buffer.from(stored, 'hex')))) {
      throw new ApiError(401, '用户名或密码不正确。');
    }

    const account = { id: register ? randomUUID() : former.id, username: normalized };
    const token = randomBytes(32).toString('hex');
    db.transaction(() => {
      if (register) {
        if (userByName.get(normalized)) throw new ApiError(409, '此用户名已被使用。');
        insertUser.run(account.id, normalized, salt + ':' + key.toString('hex'));
      }
      if (currentHash) deleteSession.run(currentHash);
      pruneSessions.run(Date.now());
      insertSession.run(hashToken(token), account.id, Date.now() + maxAge * 1000);
    })();
    send(response, register ? 201 : 200, { account, ...data.load(account.id) },
      { 'Set-Cookie': cookie(token, maxAge, request.socket.encrypted) });
  }

  return async function api(request, response, path) {
    try {
      const method = request.method;
      if (method !== 'GET') requireOrigin(request);
      const token = request.headers.cookie?.match(/(?:^|;\s*)neuron_session=([a-f0-9]{64})(?=;|$)/)?.[1];
      const digest = token ? hashToken(token) : null;
      const account = digest ? getSession.get(digest, Date.now()) : null;

      if (path === '/api/session' && method === 'GET') {
        return send(response, 200, account ? { account, ...data.load(account.id) } : { account: null });
      }
      if (method === 'POST' && ['/api/register', '/api/login'].includes(path)) {
        return await authenticate(request, response, path === '/api/register', digest);
      }
      if (!account) throw new ApiError(401, '请先登录。');
      if (request.headers['x-neuron-account'] !== account.id) {
        throw new ApiError(409, '登录账户已变化，请刷新页面。');
      }
      if (path === '/api/logout' && method === 'POST') {
        deleteSession.run(digest);
        return send(response, 200, { account: null }, { 'Set-Cookie': cookie('', 0, request.socket.encrypted) });
      }
      if (method === 'PUT' || (method === 'POST' && path === '/api/reports')) {
        const body = await json(request);
        if (!getSession.get(digest, Date.now())) throw new ApiError(401, '请先登录。');

        if (path === '/api/settings' && method === 'PUT') {
          const value = parseSettings(body);
          if (!value) throw new ApiError(400, '无效的训练设置。');
          data.saveSettings(account.id, value);
          return send(response, 200, value);
        }
        if (path === '/api/preferences' && method === 'PUT') {
          const value = parsePreferences(body);
          if (!value) throw new ApiError(400, '无效的反馈偏好。');
          data.savePreferences(account.id, value);
          return send(response, 200, value);
        }
        if (path === '/api/reports' && method === 'POST') {
          const report = parseReport(body);
          if (!report) throw new ApiError(400, '无效的训练记录。');
          return send(response, 200, data.saveReport(account.id, report));
        }
      }
      const [, id] = /^\/api\/reports\/([^/]+)$/.exec(path) ?? [];
      if (id && method === 'GET' && uuid.test(id)) {
        const report = data.report(account.id, id);
        if (report) return send(response, 200, report);
      }
      throw new ApiError(404, '未找到。');
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('Neuron Gym API error', error.code ?? error.name);
      send(response, error.status ?? 500, { error: error.status ? error.message : '暂时无法访问服务。' });
    }
  };
}
