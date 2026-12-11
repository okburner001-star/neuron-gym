import { applications, choiceModes, durationOptions, durations, modes, moduleInfo, modules, moduleTypes, operations, questionTypes, recall, settingsKey } from './content.js';
import { clock, makeQuestion } from './training.js';
import { answerInput, answerLabel, scoreAnswer, summarize } from './scoring.js';

import { brand, button, dock, icon, intro, navigation } from './components.js';
import { clearHistory, isHistoryKey, readHistory, readLocalData, readModuleSettings, writePreference, writeReport } from './storage.js';

const app = document.querySelector('#app');
let { settings, preferences, history } = readLocalData();
let selectedModule = 'memory';
const savedSettings = new Map([['memory', settings]]);
const unsavedReports = [];
const escapeHtml = value => String(value).replace(/[&<>]/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
const titleFor = module => module === 'memory' ? '口算与记忆' : moduleInfo[module][0];
const reportModule = report => Object.hasOwn(moduleInfo, report.module) ? report.module : 'memory';
const unsavedPreferences = new Set();
let latest;
let session;
let ticker;
let audio;
let screen = 'home';
let notice = '';

function moduleGrid() {
  return `<div class="module-grid">${modules.map(([name, description, id, color]) =>
    `<button class="module available" data-action="module:${id}">${icon(id, color)}
      <span class="module-copy"><strong>${name}</strong><small>${description}</small></span><span class="tag">可训练 ›</span></button>`
  ).join('')}</div>`;
}

function home() {
  const count = history.length;
  const answers = history.flatMap(report => report.attempts);
  const overall = summarize(answers);
  return `${intro('开始训练', '用几分钟练习六类认知任务，回看每一次训练表现。')}
  <section class="hero">
    <div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><b>✦</b><span></span><span></span><span></span></div>
    <div class="hero-content"><span class="eyebrow">工作记忆 · 自由训练</span><h2>口算训练</h2><p>选择题型和训练时长，按自己的节奏练习。</p>
    ${button('module:memory', '设置口算训练 <span aria-hidden="true">→</span>')}</div>
  </section>
  <div class="stats home-stats"><div><small>训练次数</small><strong>${count}<em> 次</em></strong></div><div><small>累计答题</small><strong>${overall.total}<em> 题</em></strong></div><div><small>训练正确率</small><strong>${overall.accuracy === null ? '—' : overall.accuracy + '%'}</strong></div></div>
  <section><div class="heading-row"><h2>训练模块</h2>${button('go:free', '自由训练 →', 'text')}</div>${moduleGrid()}</section>`;
}
function free() {
  return `${intro('自由训练', '选择想练习的认知模块，按自己的节奏开始。')}
  <div class="heading-row"><h2>训练模块</h2></div>${moduleGrid()}
  <section class="card exercise-card">${icon('memory', 'blue')}<div><h2>口算训练</h2><p>多步运算、方程和应用题，支持计时和不限时。</p></div>${button('module:memory', '选择口算')}</section>`;
}
function trainingSettings() {
  const selected = settings.types.length;
  const memory = selectedModule === 'memory';
  const catalog = moduleTypes[selectedModule];
  const modeChoices = memory ? modes : choiceModes;
  const choices = catalog => Object.entries(catalog).map(([id, [label, sign]]) =>
    `<button class="choice" data-action="type:${id}" aria-pressed="${settings.types.includes(id)}"><b aria-hidden="true">${sign}</b>${label}</button>`).join('');
  return `<section class="intro"><button class="back" data-action="go:free">‹ 自由训练</button><h1>${memory ? '口算与记忆设置' : titleFor(selectedModule) + '设置'}</h1><p>选择想练习的题型、模式和时长。</p></section>
  <fieldset class="card"><legend>题型 <small>已选 ${selected} / ${Object.keys(catalog).length}</small></legend>
  ${memory ? `<p class="choice-label">多步运算</p><div class="choices operation-choices">${choices(operations)}</div>
  <p class="choice-label">方程与应用</p><div class="choices operation-choices">${choices(applications)}</div>
  <p class="choice-label">比例与数字记忆</p><div class="choices operation-choices">${choices(recall)}</div>`
    : `<div class="choices operation-choices">${choices(catalog)}</div>`}
  <div class="utilities">${button('types:all', '全选', 'text')}${button('types:none', '清空', 'text')}${button('types:invert', '反选', 'text')}</div></fieldset>
  <fieldset class="card"><legend>训练模式</legend><div class="choices mode-choices">${Object.entries(modeChoices).map(([id, [label, description]]) =>
    `<button class="choice" data-action="mode:${id}" aria-pressed="${settings.mode === id}"><strong>${label}</strong><small>${description}</small></button>`).join('')}</div></fieldset>
  <fieldset class="card"><legend>训练时长</legend><div class="choices duration-choices">${durationOptions.map(id =>
    `<button class="choice" data-action="duration:${id}" aria-pressed="${settings.duration === id}">${durations[id]}</button>`).join('')}</div></fieldset>
  ${dock(`<small aria-live="polite">${selected ? `已选 ${selected} 种题型 · ${modes[settings.mode][0]} · ${durations[settings.duration]}` : '请选择至少一种题型'}</small>
  ${button('start', '开始训练 <span aria-hidden="true">→</span>', 'primary', selected ? '' : 'disabled')}`)}`;
}

function preferencesPage() {
  return `${intro('偏好设置', '训练记录、训练设置和反馈偏好仅保存在这台设备的当前浏览器中。')}
    <div class="card preference-list">
    <label>答对音效<input type="checkbox" data-pref="sound" ${preferences.sound ? 'checked' : ''}></label>
    <label>答题动效<input type="checkbox" data-pref="motion" ${preferences.motion ? 'checked' : ''}></label></div>
    <section class="card exercise-card"><div><h2>训练记录</h2><p id="history-status" role="status">可清除此浏览器中的训练历史。</p></div>
      ${button('ask-clear-history', '清除训练记录', 'danger')}</section>
    <dialog aria-labelledby="clear-history-title">
      <h2 id="clear-history-title">清除训练记录？</h2>
      <p>此操作会永久删除这个浏览器中的训练报告并重置首页进度，训练设置和反馈偏好会保留。</p>
      <div class="paired">${button('cancel-clear-history', '取消', 'secondary', 'autofocus')}${button('clear-history', '确认清除', 'danger')}</div>
    </dialog>`;
}
function progress() {
  return `${intro('训练记录', '查看此浏览器中保存的训练报告。')}
  ${history.length ? `<div class="card history">${history.map((report, index) => {
    const { total, accuracy } = summarize(report.attempts);
    const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(report.date);
    const module = reportModule(report);
    return `<button data-action="report:${index}">${icon(module, moduleInfo[module][3])}<span><strong>${report.module ? titleFor(module) : '口算训练'}</strong><small>${date} · ${total} 题</small></span><b>${accuracy === null ? '—' : accuracy + '%'} ›</b></button>`;
  }).join('')}</div>` : `<div class="card empty"><h2>还没有训练记录</h2><p>结束一轮训练后，可在这里回看表现。</p>${button('module:memory', '设置口算训练')}</div>`}`;
}
function report() {
  const { attempts, elapsed, reason } = latest;
  const module = reportModule(latest);
  const { total, correct, accuracy } = summarize(attempts);
  const average = total ? (attempts.reduce((sum, answer) => sum + answer.seconds, 0) / total).toFixed(1) : '—';
  const misses = attempts.filter(answer => !answer.correct);
  return `<section class="intro"><div class="report-mark" aria-hidden="true">✓</div><h1>训练报告</h1><p>${latest.module ? titleFor(module) : '口算训练'} · ${reason === 'time' ? '计时结束' : '已结束训练'} · ${clock(elapsed)}</p></section>
  <section class="save-state" role="status">${notice}</section>
  <div class="stats"><div><small>答对 / 已答</small><strong>${correct} / ${total}</strong></div><div><small>正确率</small><strong>${accuracy === null ? '—' : accuracy + '%'}</strong></div><div><small>平均答题用时</small><strong>${average}<em>${total ? ' 秒' : ''}</em></strong></div></div>
  ${total ? `<section class="card"><h2>题型表现</h2><div class="breakdown">${Object.entries(questionTypes).map(([type, [label]]) => {
    const row = summarize(attempts.filter(answer => answer.type === type));
    return row.total ? `<div><span>${label}</span><progress max="${row.total}" value="${row.correct}" aria-label="${label}正确题数"></progress><b>${row.correct} / ${row.total}</b></div>` : '';
  }).join('')}</div></section>` : ''}
  <section class="card"><h2>错题回顾</h2>${misses.length ? `<ul class="review">${misses.map(answer =>
    `<li><div><strong>${escapeHtml(answer.expression)}</strong>
      ${answer.explanation ? `<small>${escapeHtml(answer.explanation)}</small>` : ''}
      <small>正确答案 ${escapeHtml(answerLabel(answer, answer.value))}${answer.unit ? ' ' + escapeHtml(answer.unit) : ''} · 你的答案 ${escapeHtml(answerLabel(answer, answer.input))}</small></div></li>`).join('')}</ul>` :
    `<p>${total ? '本次训练没有错题。' : '本次训练没有已提交的答案。'}</p>`}</section>
  ${dock(button('go:home', '返回首页', 'secondary') + button('module:' + module, '再练一轮'), true)}`;
}

const choiceLetters = ['A', 'B', 'C', 'D'];
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', '⌫'];

function exercise() {
  const choice = session.question.rule === 'choice.1';
  const title = titleFor(session.module);
  return `<main class="workout" aria-label="${title}">

    <header class="workout-head">
      <button class="exit" data-action="exit" aria-label="退出训练">×</button>
      <div><div class="workout-label"><strong>${title}</strong><span id="counter"></span></div><progress id="timer-progress" aria-label="训练时间"></progress></div>
      <span class="timer" id="timer"></span>
    </header>
    <section class="question" tabindex="0" aria-label="当前题目"><div><p id="question-instruction"></p><h1 id="expression" aria-live="polite"></h1></div></section>
    <div class="answer" id="answer" aria-label="你的答案"></div>
    ${choice ? `<div class="keypad choice-pad" role="group" aria-label="答案选项">${choiceLetters.map((letter, index) =>
      `<button type="button" data-action="option:${index}" aria-pressed="false"><b>${letter}</b><span></span></button>`).join('')}</div>`
      : `<div class="keypad" role="group" aria-label="数字键盘">${keys.map(key =>
        `<button type="button" data-action="key:${key}" aria-label="${key === '⌫' ? '退格' : key === '−' ? '负号' : key}">${key}</button>`).join('')}</div>`}
    <div class="feedback" id="feedback" role="status" aria-atomic="true"></div>
    ${button('submit', '确认答案', 'primary workout-action')}
    <dialog aria-labelledby="exit-title"><h2 id="exit-title">结束本次训练？</h2><p>已提交的答案会保存到训练记录。</p>
      <div class="paired">${button('resume', '继续答题', 'secondary')}${button('finish', '结束并保存')}</div>
    </dialog>
  </main>`;
}
const screens = { home, free, settings: trainingSettings, preferences: preferencesPage, progress, report };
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
    <div id="profile-status" class="save-state" role="status">${unsavedPreferences.size ? '部分偏好仅在当前页面生效。' : ''}</div></main>`;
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
  const { question, input, attempts, evaluated, previewing } = session;
  const choice = question.rule === 'choice.1';
  const recallQuestion = question.rule === 'digits.1';
  const index = attempts.length + (evaluated ? 0 : 1);
  document.querySelector('#counter').textContent = '第 ' + index + ' 题';
  const expression = document.querySelector('#expression');
  const prompt = recallQuestion && !previewing ? '请倒序输入数字' : question.expression;
  if (expression.textContent !== prompt) expression.textContent = prompt;
  expression.classList.toggle('word-problem', choice || Boolean(question.unit));
  document.querySelector('#question-instruction').textContent = choice ? '选择最合适的一项'
    : recallQuestion ? previewing ? '记住数字，稍后倒序输入' : '从最后一位开始'
    : question.instruction ?? (question.unit ? '输入数值（单位 ' + question.unit + '）' : '计算下面的结果');
  const field = document.querySelector('#answer');
  field.textContent = choice ? input ? '已选 ' + choiceLetters[Number(input)] : '选择一个答案'
    : previewing ? '记忆中…' : input || '输入答案';
  field.classList.toggle('placeholder', !input);
  const feedback = document.querySelector('#feedback');
  const expected = choice ? choiceLetters[question.value] : answerLabel(question, question.value);
  const answer = question.unit ? expected + ' ' + question.unit : expected;
  const message = evaluated ? evaluated.correct ? '✓ 回答正确' : '正确答案是 ' + answer : '';
  if (feedback.textContent !== message) feedback.textContent = message;
  feedback.className = 'feedback' + (evaluated ? evaluated.correct ? ' success' : ' error' : '');
  const action = document.querySelector('[data-action="submit"]');
  action.textContent = evaluated ? '继续' : '确认答案';
  action.classList.toggle('confirmed', Boolean(evaluated?.correct));
  action.disabled = !evaluated && (previewing || answerInput(question, input) === null);
  for (const [index, control] of [...document.querySelectorAll('.keypad button')].entries()) {
    control.setAttribute('aria-disabled', String(Boolean(evaluated || previewing)));
    if (choice) {
      control.querySelector('span').textContent = question.options[index];
      control.setAttribute('aria-pressed', String(input === String(index)));
    }
  }
  updateTime();
}

function beginQuestion(question, now) {
  Object.assign(session, {
    question, input: '', evaluated: null,
    shown: now + (question.previewMs ?? 0), previewing: Boolean(question.previewMs),
  });
}

function tick() {
  if (session?.previewing && Date.now() >= session.shown) {
    session.previewing = false;
    session.shown = Date.now();
    updateExercise();
  } else updateTime();
}

function start() {
  if (!settings.types.length) return;
  refreshHistory();
  const configuration = { ...structuredClone(settings), module: selectedModule };
  const question = makeQuestion(configuration, [...history].reverse());
  if (!question) return;
  if (preferences.sound && globalThis.AudioContext) {
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    } catch { audio = undefined; }
  }
  const now = Date.now();
  session = { module: selectedModule, settings: configuration, started: now, attempts: [], advanceAfter: 0 };
  beginQuestion(question, now);
  go('exercise');
  app.querySelector('.question').focus();
  ticker = setInterval(tick, 100);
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
  if (!session || session.evaluated || session.previewing || document.querySelector('dialog').open) return;
  if (session.question.rule === 'choice.1') {
    if (!/^[1-4]$/.test(key)) return;
    session.input = String(Number(key) - 1);
  } else if (key === '⌫') session.input = session.input.slice(0, -1);
  else if (key === '−') {
    if (session.question.rule === 'digits.1') return;
    session.input = session.input.startsWith('-') ? session.input.slice(1) : '-' + session.input;
  } else if (session.input.replace('-', '').length < (session.question.rule === 'digits.1' ? session.question.value.length : 8)) {
    session.input += key;
  }
  updateExercise();
}
function submit() {
  if (!session || document.querySelector('dialog').open) return;
  updateTime();
  if (!session) return;
  const now = Date.now();
  if (session.evaluated) {
    if (now < session.advanceAfter) return;
    const next = makeQuestion(session.settings, [...history].reverse().concat(session), session.question.expression);
    beginQuestion(next, now);
    app.querySelector('.question').scrollTop = 0;
    app.querySelector('.question').focus({ preventScroll: true });
  } else {
    if (session.previewing) return;
    const result = scoreAnswer(session.question, session.input, (now - session.shown) / 1000);
    if (!result) return;
    session.evaluated = result;
    session.attempts.push(result);
    session.advanceAfter = now + 330;
    if (session.evaluated.correct) playCorrect();
  }
  updateExercise();
}
function savePreference(key, value) {
  if (writePreference(key, value)) unsavedPreferences.delete(key);
  else unsavedPreferences.add(key);
  document.getElementById('profile-status').textContent =
    unsavedPreferences.size ? '部分偏好仅在当前页面生效。' : '';
}

function refreshHistory() {
  history = [...unsavedReports, ...readHistory()].sort((a, b) => b.date - a.date);
}

function finish(reason) {
  if (!session) return;
  clearInterval(ticker);
  const date = Date.now();
  const elapsed = Math.floor((date - session.started) / 1000);
  latest = { id: crypto.randomUUID(), module: session.module, attempts: session.attempts, date, reason,
    elapsed: reason === 'time' ? session.settings.duration : elapsed };
  if (writeReport(latest)) notice = '已保存到此浏览器';
  else {
    notice = '浏览器无法写入存储，记录仅保存在当前页面。';
    unsavedReports.push(latest);
  }
  refreshHistory();
  session = undefined;
  screen = 'report';
  render();
  window.scrollTo(0, 0);
  const heading = app.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}
window.addEventListener('storage', event => {
  if (event.key === null || isHistoryKey(event.key)) {
    refreshHistory();
    if (screen === 'home' || screen === 'progress') render();
  }
});

app.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control || control.disabled) return;
  const [action, value] = control.dataset.action.split(':');
  switch (action) {
    case 'go': go(value); return;
    case 'module':
      selectedModule = value;
      settings = savedSettings.get(value) ?? readModuleSettings(value);
      go('settings');
      return;
    case 'ask-clear-history': app.querySelector('dialog').showModal(); return;
    case 'cancel-clear-history': app.querySelector('dialog').close(); return;
    case 'clear-history': {
      const cleared = clearHistory();
      if (cleared) {
        unsavedReports.length = 0;
        latest = undefined;
      }
      refreshHistory();
      app.querySelector('dialog').close();
      document.getElementById('history-status').textContent = cleared
        ? '已清除训练记录。'
        : '浏览器无法完成清除，请重试。';
      return;
    }
    case 'start': start(); return;
    case 'exit': app.querySelector('dialog').showModal(); return;
    case 'resume': app.querySelector('dialog').close(); return;
    case 'finish': finish('exit'); return;
    case 'key': enterKey(value); return;
    case 'option': enterKey(String(Number(value) + 1)); return;
    case 'submit': submit(); return;
    case 'report': latest = history[Number(value)]; go('report'); return;
    case 'type': settings = { ...settings, types: settings.types.includes(value)
      ? settings.types.filter(type => type !== value) : [...settings.types, value] }; break;
    case 'types': settings = { ...settings, types: Object.keys(moduleTypes[selectedModule]).filter(type =>
      value === 'all' || (value === 'invert' && !settings.types.includes(type))) }; break;
    case 'mode': settings = { ...settings, mode: value }; break;
    case 'duration': settings = { ...settings, duration: Number(value) }; break;
    default: return;
  }
  savedSettings.set(selectedModule, settings);
  savePreference(settingsKey(selectedModule), settings);
  const focused = document.activeElement === control;
  render();
  if (focused) app.querySelector(`[data-action="${control.dataset.action}"]`)?.focus({ preventScroll: true });
});
app.addEventListener('change', event => {
  if (event.target.dataset.pref) {
    preferences = { ...preferences, [event.target.dataset.pref]: event.target.checked };
    savePreference('preferences', preferences);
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
    event.target.closest('.keypad:not(.choice-pad), [data-action="submit"]'))) {
    event.preventDefault();
    if (!event.repeat) submit();
  } else if (key === 'Escape') {
    event.preventDefault();
    app.querySelector('dialog').showModal();
  }
});
render();
