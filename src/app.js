import { defaults, durationOptions, durations, modes, modules, operations } from './content.js';
import { clock, makeQuestion, summarize } from './training.js';

import { brand, button, dock, icon, intro, navigation } from './components.js';
import { accountData, api, authChangeKey, guestData, notifyAuthChange, writeGuest } from './storage.js';

const app = document.querySelector('#app');
let { account, settings, preferences, history } = guestData();
let authMode = 'login';
let authBusy = false;
let authReady = false;
let pendingReport;
const pendingProfile = new Map();
const profileErrors = new Set();
let profileQueue = Promise.resolve();
let latest;
let session;
let ticker;
let audio;
let screen = 'home';
let notice = '';

function moduleGrid() {
  return `<div class="module-grid">${modules.map(([name, description, id, color], index) => {
    const content = `${icon(id, color)}<span class="module-copy"><strong>${name}</strong><small>${description}</small></span><span class="tag">${index ? '规划中' : '可训练 ›'}</span>`;
    return index ? `<div class="module">${content}</div>`
      : `<button class="module available" data-action="go:settings">${content}</button>`;
  }).join('')}</div>`;
}

function home() {
  const count = history.length;
  const answers = history.flatMap(report => report.attempts);
  const overall = summarize(answers);
  return `${intro('开始训练', '用几分钟练习心算，记录每一次训练表现。')}
  <section class="hero">
    <div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><b>✦</b><span></span><span></span><span></span></div>
    <div class="hero-content"><span class="eyebrow">工作记忆 · 自由训练</span><h2>口算训练</h2><p>选择题型和训练时长，按自己的节奏练习。</p>
    ${button('go:settings', '设置口算训练 <span aria-hidden="true">→</span>')}</div>
  </section>
  <div class="stats home-stats"><div><small>训练次数</small><strong>${count}<em> 次</em></strong></div><div><small>累计答题</small><strong>${overall.total}<em> 题</em></strong></div><div><small>口算正确率</small><strong>${overall.accuracy === null ? '—' : overall.accuracy + '%'}</strong></div></div>
  <section><div class="heading-row"><h2>训练模块</h2>${button('go:free', '自由训练 →', 'text')}</div>${moduleGrid()}</section>`;
}
function free() {
  return `${intro('自由训练', '选择想练习的认知模块，按自己的节奏开始。')}
  <div class="heading-row"><h2>训练模块</h2></div>${moduleGrid()}
  <section class="card exercise-card">${icon('memory', 'blue')}<div><h2>基础口算</h2><p>练习加减乘除，支持计时和不限时。</p></div>${button('go:settings', '选择口算')}</section>`;
}
function trainingSettings() {
  const selected = settings.types.length;
  const blocked = Boolean(pendingReport);
  return `<section class="intro"><button class="back" data-action="go:free">‹ 自由训练</button><h1>口算训练设置</h1><p>选择想练习的题型、模式和时长。</p></section>
  <fieldset class="card"><legend>题型 <small>已选 ${selected} / 4</small></legend><div class="choices operation-choices">
  ${Object.entries(operations).map(([id, [label, sign]]) =>
    `<button class="choice" data-action="type:${id}" aria-pressed="${settings.types.includes(id)}"><b aria-hidden="true">${sign}</b>${label}</button>`).join('')}
  </div><div class="utilities">${button('types:all', '全选', 'text')}${button('types:none', '清空', 'text')}${button('types:invert', '反选', 'text')}</div></fieldset>
  <fieldset class="card"><legend>训练模式</legend><div class="choices mode-choices">${Object.entries(modes).map(([id, [label, description]]) =>
    `<button class="choice" data-action="mode:${id}" aria-pressed="${settings.mode === id}"><strong>${label}</strong><small>${description}</small></button>`).join('')}</div></fieldset>
  <fieldset class="card"><legend>训练时长</legend><div class="choices duration-choices">${durationOptions.map(id =>
    `<button class="choice" data-action="duration:${id}" aria-pressed="${settings.duration === id}">${durations[id]}</button>`).join('')}</div></fieldset>
  ${dock(`<small aria-live="polite">${blocked ? '请先保存上一轮训练报告' : selected ? `已选 ${selected} 种题型 · ${modes[settings.mode][0]} · ${durations[settings.duration]}` : '请选择至少一种题型'}</small>
  ${button('start', '开始训练 <span aria-hidden="true">→</span>', 'primary', selected && !blocked ? '' : 'disabled')}`)}`;
}

function preferencesPage() {
  return `${intro('偏好设置', account ? '这些偏好保存在你的账户。' : '访客偏好保存在当前浏览器。')}
    <section class="card exercise-card"><div><h2>账户</h2><p>${account ? '已登录 · ' + account.username : '当前以访客身份训练'}</p></div>
    ${button('go:account', account ? '管理账户' : '登录或注册')}</section><div class="card preference-list">
    <label>答对音效<input type="checkbox" data-pref="sound" ${preferences.sound ? 'checked' : ''}></label>
    <label>答题动效<input type="checkbox" data-pref="motion" ${preferences.motion ? 'checked' : ''}></label></div>`;
}
function progress() {
  return `${intro('训练记录', account ? '查看你的账户中保存的口算训练。' : '查看此浏览器中保存的访客训练。')}
  ${history.length ? `<div class="card history">${history.map((report, index) => {
    const { total, accuracy } = summarize(report.attempts);
    const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(report.date);
    return `<button data-action="report:${index}">${icon('memory', 'blue')}<span><strong>口算训练</strong><small>${date} · ${total} 题</small></span><b>${accuracy === null ? '—' : accuracy + '%'} ›</b></button>`;
  }).join('')}</div>` : `<div class="card empty"><h2>还没有训练记录</h2><p>结束一轮口算后，可在这里回看表现。</p>${button('go:settings', '设置口算训练')}</div>`}`;
}
function report() {
  const { attempts, elapsed, reason } = latest;
  const { total, correct, accuracy } = summarize(attempts);
  const average = total ? (attempts.reduce((sum, answer) => sum + answer.seconds, 0) / total).toFixed(1) : '—';
  const misses = attempts.filter(answer => !answer.correct);
  return `<section class="intro"><div class="report-mark" aria-hidden="true">✓</div><h1>训练报告</h1><p>${reason === 'time' ? '计时结束' : '已结束训练'} · ${clock(elapsed)}</p></section>
  <section class="save-state" id="report-status" role="status">${reportStatus()}</section>
  <div class="stats"><div><small>答对 / 已答</small><strong>${correct} / ${total}</strong></div><div><small>正确率</small><strong>${accuracy === null ? '—' : accuracy + '%'}</strong></div><div><small>平均答题用时</small><strong>${average}<em>${total ? ' 秒' : ''}</em></strong></div></div>
  ${total ? `<section class="card"><h2>题型表现</h2><div class="breakdown">${Object.entries(operations).map(([type, [label]]) => {
    const row = summarize(attempts.filter(answer => answer.type === type));
    return row.total ? `<div><span>${label}</span><progress max="${row.total}" value="${row.correct}" aria-label="${label}正确题数"></progress><b>${row.correct} / ${row.total}</b></div>` : '';
  }).join('')}</div></section>` : ''}
  <section class="card"><h2>错题回顾</h2>${misses.length ? `<ul class="review">${misses.map(answer =>
    `<li><strong>${answer.expression} = ${answer.value}</strong><small>你的答案 ${answer.input}</small></li>`).join('')}</ul>` :
    `<p>${total ? '本次训练没有错题。' : '本次训练没有已提交的答案。'}</p>`}</section>
  ${dock(button('go:home', '返回首页', 'secondary') + button('go:settings', '再练一轮'), true)}`;
}

const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', '⌫'];

function exercise() {
  return `<main class="workout" aria-label="口算训练">
    <header class="workout-head">
      <button class="exit" data-action="exit" aria-label="退出训练">×</button>
      <div><div class="workout-label"><strong>口算训练</strong><span id="counter"></span></div><progress id="timer-progress" aria-label="训练时间"></progress></div>
      <span class="timer" id="timer"></span>
    </header>
    <section class="question" tabindex="0" aria-label="当前题目"><div><p>计算下面的结果</p><h1 id="expression"></h1></div></section>
    <div class="answer" id="answer" aria-label="你的答案"></div>
    <div class="keypad" role="group" aria-label="数字键盘">${keys.map(key =>
      `<button type="button" data-action="key:${key}" aria-label="${key === '⌫' ? '退格' : key === '−' ? '负号' : key}">${key}</button>`).join('')}</div>
    <div class="feedback" id="feedback" role="status" aria-atomic="true"></div>
    ${button('submit', '确认答案', 'primary workout-action')}
    <dialog aria-labelledby="exit-title"><h2 id="exit-title">结束本次训练？</h2><p>已提交的答案会保存到训练记录。</p>
      <div class="paired">${button('resume', '继续答题', 'secondary')}${button('finish', '结束并保存')}</div>
    </dialog>
  </main>`;
}
function accountPage() {
  if (account) {
    return `${intro('账户', '已登录 · ' + account.username)}
      <section class="card"><p>退出后，将回到此浏览器的访客空间。</p>
      <p class="form-message" role="status"></p>${button('logout', '退出登录', 'secondary')}</section>`;
  }
  const register = authMode === 'register';
  const label = register ? '创建账户' : '登录';
  return `${intro(label, '登录后，新训练记录与偏好会保存到你的账户。访客记录仍保留在本浏览器。')}
    <form class="card auth-form">
      <label>用户名<input name="username" autocomplete="username" required pattern="[a-zA-Z0-9_]{3,30}" maxlength="30"></label>
      <label>密码<input type="password" name="password" autocomplete="${register ? 'new-password' : 'current-password'}" required maxlength="128"></label>
      <small>用户名可用英文字母、数字和下划线。密码须为 10–128 字节。</small>
      <p class="form-message" role="status"></p>
      <button class="button primary" type="submit" ${authReady ? '' : 'disabled'}>${label}</button>
      ${button('auth-toggle', register ? '已有账户？登录' : '没有账户？注册', 'text')}
    </form>`;
}

const screens = { home, free, settings: trainingSettings, preferences: preferencesPage, progress, report, account: accountPage };
function render() {
  document.documentElement.dataset.motion = preferences.motion ? 'on' : 'off';
  app.dataset.screen = screen;
  if (screen === 'exercise') {
    app.innerHTML = exercise();
    updateExercise();
    return;
  }
  app.innerHTML = `<aside class="rail">${brand}${navigation(screen)}</aside>
    <header class="mobile-header">${brand}</header><main class="page">${screens[screen]()}
    <div id="profile-status" class="save-state" role="status">${profileStatus()}</div></main>`;
}
function go(destination) {
  notice = '';
  screen = destination;
  render();
  window.scrollTo(0, 0);
  const heading = app.querySelector('h1');
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
}

function updateTime() {
  if (!session) return;
  const elapsed = Math.floor((Date.now() - session.started) / 1000);
  const limit = session.settings.duration;
  if (limit && elapsed >= limit) {
    finish('time');
    return;
  }
  const time = clock(limit ? limit - elapsed : elapsed);
  const timer = document.querySelector('#timer');
  if (timer.textContent !== time) timer.textContent = time;
  const bar = document.querySelector('#timer-progress');
  bar.hidden = !limit;
  bar.max = limit || 1;
  bar.value = elapsed;
}

function updateExercise() {
  const { question, input, attempts, evaluated } = session;
  const index = attempts.length + (evaluated ? 0 : 1);
  document.querySelector('#counter').textContent = '第 ' + index + ' 题';
  document.querySelector('#expression').textContent = question.expression;
  const field = document.querySelector('#answer');
  field.textContent = input || '输入答案';
  field.classList.toggle('placeholder', !input);
  const feedback = document.querySelector('#feedback');
  const message = evaluated
    ? evaluated.correct ? '✓ 回答正确' : `正确答案是 ${question.value}`
    : '';
  if (feedback.textContent !== message) feedback.textContent = message;
  feedback.className = 'feedback' + (evaluated ? evaluated.correct ? ' success' : ' error' : '');
  const action = document.querySelector('[data-action="submit"]');
  action.textContent = evaluated ? '继续' : '确认答案';
  action.classList.toggle('confirmed', Boolean(evaluated?.correct));
  action.disabled = !evaluated && !/^-?\d+$/.test(input);
  for (const key of document.querySelectorAll('.keypad button')) {
    key.setAttribute('aria-disabled', String(Boolean(evaluated)));
  }
  updateTime();
}

function start() {
  if (!settings.types.length || pendingReport) return;
  if (preferences.sound && globalThis.AudioContext) {
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    } catch { audio = undefined; }
  }
  const now = Date.now();
  session = { settings: structuredClone(settings), started: now, shown: now, input: '',
    attempts: [], evaluated: null, advanceAfter: 0, question: makeQuestion(settings, [...history].reverse()) };
  go('exercise');
  app.querySelector('.question').focus();
  ticker = setInterval(updateTime, 200);
}
function playCorrect() {
  if (!preferences.sound || audio?.state !== 'running') return;
  const time = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.setValueAtTime(660, time);
  oscillator.frequency.setValueAtTime(880, time + 0.06);
  gain.gain.setValueAtTime(0.09, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(time);
  oscillator.stop(time + 0.19);
}
function enterKey(key) {
  if (!session || session.evaluated || document.querySelector('dialog').open) return;
  if (key === '⌫') session.input = session.input.slice(0, -1);
  else if (key === '−') {
    session.input = session.input.startsWith('-') ? session.input.slice(1) : '-' + session.input;
  } else if (session.input.replace('-', '').length < 6) session.input += key;
  updateExercise();
}
function submit() {
  if (!session || document.querySelector('dialog').open) return;
  updateTime();
  if (!session) return;
  const now = Date.now();
  if (session.evaluated) {
    if (now < session.advanceAfter) return;
    session.question = makeQuestion(session.settings, [...history].reverse().concat(session), session.question.expression);
    session.input = '';
    session.evaluated = null;
    session.shown = now;
    app.querySelector('.question').scrollTop = 0;
    app.querySelector('.question').focus({ preventScroll: true });
  } else {
    if (!/^-?\d+$/.test(session.input)) return;
    const input = Number(session.input);
    session.evaluated = { ...session.question, input, correct: input === session.question.value,
      seconds: (now - session.shown) / 1000 };
    session.attempts.push(session.evaluated);
    session.advanceAfter = now + 330;
    if (session.evaluated.correct) playCorrect();
  }
  updateExercise();
}
function reportStatus() {
  if (pendingReport?.value === latest) {
    return pendingReport.saving ? '正在保存到你的账户…' :
      '当前报告尚未保存。' + button('retry-report', '重试保存', 'text');
  }
  return notice;
}
function profileStatus() {
  const profile = profileErrors.size ? '部分偏好尚未保存。' + button('retry-profile', '重试保存偏好', 'text') : '';
  const report = pendingReport && screen !== 'report'
    ? pendingReport.saving ? '正在保存上一轮报告…' : '上一轮报告尚未保存。' + button('retry-report', '重试保存报告', 'text')
    : '';
  return profile + report;
}
function setStatus(id, content) {
  const slot = document.getElementById(id);
  if (slot) slot.innerHTML = content;
}
function saveProfile(key, value) {
  if (!account) {
    writeGuest(key, value);
    return;
  }
  const owner = account;
  pendingProfile.set(key, value);
  profileQueue = profileQueue.then(async () => {
    if (account !== owner || pendingProfile.get(key) !== value) return;
    try {
      await api(key, { method: 'PUT', body: value, account: owner });
      if (account !== owner || pendingProfile.get(key) !== value) return;
      pendingProfile.delete(key);
      profileErrors.delete(key);
    } catch {
      if (account === owner && pendingProfile.get(key) === value) profileErrors.add(key);
    }
    setStatus('profile-status', profileStatus());
  });
}
async function saveReport() {
  const item = pendingReport;
  if (!item || item.saving || account !== item.owner) return;
  item.saving = true;
  setStatus('report-status', reportStatus());
  setStatus('profile-status', profileStatus());
  try {
    const saved = await api('reports', { method: 'POST', body: item.value, account: item.owner });
    if (account !== item.owner || pendingReport !== item) return;
    history = [saved, ...history.filter(record => record.id !== saved.id)];
    if (latest === item.value) latest = saved;
    pendingReport = undefined;
    notice = '已保存到账户';
    if (['home', 'progress', 'settings'].includes(screen)) render();
  } catch {
    item.saving = false;
  }
  setStatus('report-status', reportStatus());
  setStatus('profile-status', profileStatus());
}
function finish(reason) {
  if (!session) return;
  clearInterval(ticker);
  const date = Date.now();
  const elapsed = Math.floor((date - session.started) / 1000);
  latest = { id: crypto.randomUUID(), attempts: session.attempts, date, reason,
    elapsed: reason === 'time' ? session.settings.duration : elapsed };
  if (account) {
    pendingReport = { value: latest, owner: account, saving: false };
    notice = '';
  } else {
    history = [latest, ...history];
    notice = writeGuest('history', history) ? '' : '记录仅保存在当前页面';
  }
  session = undefined;
  screen = 'report';
  render();
  window.scrollTo(0, 0);
  const heading = app.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  if (account) void saveReport();
}
function applyIdentity(result) {
  ({ account, settings, preferences, history } = result.account ? accountData(result) : guestData());
  pendingReport = undefined;
  latest = undefined;
  pendingProfile.clear();
  profileErrors.clear();
}
function showAuthError(error) {
  const message = app.querySelector('.form-message');
  if (message) message.textContent = error.status ? error.message : '暂时无法访问服务，请重试。';
}
async function logout(control) {
  if (authBusy) return;
  if (pendingReport) {
    showAuthError({ status: 409, message: '请先保存上一轮训练报告，再退出登录。' });
    return;
  }
  authBusy = true;
  control.disabled = true;
  try {
    await profileQueue;
    await api('logout', { method: 'POST', account });
    applyIdentity({ account: null });
    authMode = 'login';
    notifyAuthChange();
    go('home');
  } catch (error) {
    showAuthError(error);
  } finally {
    authBusy = false;
    control.disabled = false;
  }
}

app.addEventListener('submit', async event => {
  if (!event.target.matches('.auth-form')) return;
  event.preventDefault();
  if (authBusy || !authReady) return;
  authBusy = true;
  const form = event.target;
  const control = form.querySelector('[type=submit]');
  control.disabled = true;
  try {
    const body = Object.fromEntries(new FormData(form));
    const result = await api(authMode, { method: 'POST', body });
    applyIdentity(result);
    form.reset();
    notifyAuthChange();
    go('home');
  } catch (error) {
    showAuthError(error);
  } finally {
    authBusy = false;
    control.disabled = false;
  }
});
window.addEventListener('storage', event => {
  if (event.key === authChangeKey) location.reload();
});

app.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control || control.disabled) return;
  const [action, value] = control.dataset.action.split(':');
  switch (action) {
    case 'go':
      if (!authBusy) go(value);
      return;
    case 'auth-toggle':
      if (!authBusy) {
        authMode = authMode === 'login' ? 'register' : 'login';
        go('account');
      }
      return;
    case 'logout': void logout(control); return;
    case 'retry-report': void saveReport(); return;
    case 'retry-profile':
      for (const key of profileErrors) saveProfile(key, pendingProfile.get(key));
      return;
    case 'start': start(); return;
    case 'exit': app.querySelector('dialog').showModal(); return;
    case 'resume': app.querySelector('dialog').close(); return;
    case 'finish': finish('exit'); return;
    case 'key': enterKey(value); return;
    case 'submit': submit(); return;
    case 'report': latest = history[Number(value)]; go('report'); return;
    case 'type': settings = { ...settings, types: settings.types.includes(value)
      ? settings.types.filter(type => type !== value) : [...settings.types, value] }; break;
    case 'types': settings = { ...settings, types: Object.keys(operations).filter(type =>
      value === 'all' || (value === 'invert' && !settings.types.includes(type))) }; break;
    case 'mode': settings = { ...settings, mode: value }; break;
    case 'duration': settings = { ...settings, duration: Number(value) }; break;
    default: return;
  }
  saveProfile('settings', settings);
  const focused = document.activeElement === control;
  render();
  if (focused) app.querySelector(`[data-action="${control.dataset.action}"]`)?.focus({ preventScroll: true });
});
app.addEventListener('change', event => {
  if (event.target.dataset.pref) {
    preferences = { ...preferences, [event.target.dataset.pref]: event.target.checked };
    saveProfile('preferences', preferences);
    document.documentElement.dataset.motion = preferences.motion ? 'on' : 'off';
  }
});
window.addEventListener('keydown', event => {
  if (!session || document.querySelector('dialog').open || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (/^\d$/.test(key) || key === 'Backspace' || key === '-') {
    event.preventDefault();
    enterKey(key === 'Backspace' ? '⌫' : key === '-' ? '−' : key);
  } else if (key === 'Enter' && (!event.target.closest?.('button') ||
    event.target.closest('.keypad, [data-action="submit"]'))) {
    event.preventDefault();
    if (!event.repeat) submit();
  } else if (key === 'Escape') {
    event.preventDefault();
    app.querySelector('dialog').showModal();
  }
});
app.innerHTML = '<main class="page"><p role="status">正在加载 Neuron Gym…</p></main>';
try {
  applyIdentity(await api('session'));
  authReady = true;
  render();
} catch {
  app.innerHTML = '<main class="page"><h1>暂时无法加载</h1><p>请确认本地服务正在运行，再刷新页面。</p></main>';
}
