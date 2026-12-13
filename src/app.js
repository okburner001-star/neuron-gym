import { analyzeTraining } from './analytics.js';
import { applications, choiceModes, durationOptions, durations, modes, moduleInfo, modules, moduleTypes, operations, questionTypes, recall, settingsKey, specialtyNotes, trainingPrinciples } from './content.js';
import { assessmentLength, assessmentSize, baselineLength, baselineVersion, assessmentQuestionSettings, assessmentResults, assessmentVersion } from './assessment.js';
import { writtenBank, writtenContext, writtenModuleAt, writtenReference } from './written.js';
import { clock, homeProjects, homeQuestionSettings, makeQuestion } from './training.js';
import { answerInput, answerLabel, moduleScores, scoreAnswer, selfAssessmentScore, summarize, writtenLimit } from './scoring.js';

import { abilityProfile, completedBaseline } from './profile.js';
import { activeTime, dailyLengths, dailyRecommendation, snapshot } from './session.js';
import { brand, button, dock, icon, intro, navigation } from './components.js';
import { baselineSkipped, clearHistory, isDraftKey, readDraft, readDrafts, removeDraft, writeDraft, readPracticeOptions, isHistoryKey, readHistory, readLocalData, readModuleSettings, readHomeProjects, writePreference, writeReport } from './storage.js';

const app = document.querySelector('#app');
let { settings, preferences, history } = readLocalData();
let selectedModule = 'memory';
let selectedFormat = 'objective';
let homeSelection = readHomeProjects();
let homeOptions = readPracticeOptions('home-options');
let dailyOptions = readPracticeOptions('daily-options', { mode: 'adaptive', duration: 0 });
let dailyLength = 6;
let displayedDaily;
let skipBaseline = baselineSkipped();
const assessmentTitle = version => version === baselineVersion ? '基准测试' : '综合测验';
const memoryDrafts = new Map();
let unlock;
let opening = false;
let lastCheckpoint = 0;
const savedSettings = new Map([['memory', settings]]);
const unsavedReports = [];
const escapeHtml = value => String(value).replace(/[&<>]/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
const titleFor = module => module === 'memory' ? '口算与记忆' : moduleInfo[module][0];
const reportModule = report => Object.hasOwn(moduleInfo, report.module) ? report.module : 'memory';
const reportTitle = report => report.assessment ? assessmentTitle(report.assessment) : report.daily ? '日常综合训练' : report.format === 'mixed' ? '综合训练' : report.projects?.length > 1 ? '综合文字训练'
  : report.module ? titleFor(reportModule(report)) + (report.format === 'written' ? ' · 文字练习' : '')
  : '口算训练';
const unsavedPreferences = new Set();
let latest;
let session;
let ticker;
let audio;
let screen = 'home';
let notice = '';

function homeCard(project) {
  const { id, module, format } = project;
  const [name, description, , color] = moduleInfo[module];
  const selected = homeSelection.includes(id);
  return `<button class="module available" data-action="pick-project:${id}" aria-pressed="${selected}">${icon(module, color)}
    <span class="module-copy"><strong>${name}</strong><small>${format === 'written' ? '文字训练' : description}</small>
    <small class="module-principle">${trainingPrinciples[module]}</small></span><span class="tag">${selected ? '已选' : '未选'}</span></button>`;
}

function homeStartCopy() {
  return homeSelection.length ? `已选 ${homeSelection.length} 项 · ${modes[homeOptions.mode][0]}难度 · ${durations[homeOptions.duration]}` : '请选择至少一项训练';
}

function homeModulePicker() {
  return `<section class="training-section" aria-labelledby="home-modules">
    <h2 id="home-modules">训练模块</h2><p>可多选，按所选项目轮流出题。</p>
    <div class="module-grid">${homeProjects.map(homeCard).join('')}</div>
    <div class="utilities">${button('home-selection:all', '全选', 'text')}${button('home-selection:none', '清空', 'text')}${button('home-selection:invert', '反选', 'text')}</div>
    <details class="practice-options"><summary>训练选项</summary>${practiceOptions('home', homeOptions)}</details>
    <div class="training-start"><small id="home-selection-status" role="status">${homeStartCopy()}</small>
      ${button('start-home', '开始训练', 'primary', homeSelection.length ? '' : 'disabled')}</div>
  </section>`;
}
function practiceOptions(scope, options) {
  const choices = (group, entries, current) => entries.map(([id, label]) =>
    `<button class="choice" data-action="${scope}-${group}:${id}" aria-pressed="${id === current}">${label}</button>`).join('');
  return `<fieldset class="card"><legend>训练模式</legend><div class="choices ${scope === 'daily' ? 'duration-choices' : 'mode-choices'}">
    ${choices('mode', [...(scope === 'daily' ? [['adaptive', '自适应']] : []),
      ...Object.entries(modes).map(([id, [label]]) => [id, label])], options.mode)}</div></fieldset>
    <fieldset class="card"><legend>训练时长</legend><div class="choices duration-choices">
    ${choices('duration', durationOptions.map(id => [id, durations[id]]), options.duration)}</div></fieldset>`;
}

function unfinishedTraining() {
  const drafts = new Map(readDrafts().map(draft => [draft.id, draft]));
  for (const [id, draft] of memoryDrafts) drafts.set(id, draft);
  for (const report of unsavedReports) drafts.delete(report.id);
  const rows = [...drafts.values()].sort((a, b) => b.savedAt - a.savedAt);
  if (!rows.length) return '';
  const row = draft => `<div class="resume-row"><div><strong>${reportTitle(draft)}</strong>
    <small>已答 ${draft.attempts.length} 题 · 用时 ${clock(Math.floor(draft.elapsedMs / 1000))}</small></div>
    ${button('restore:' + draft.id, '继续训练', 'secondary')}</div>`;
  return `<section class="card"><h2>继续上次训练</h2>${row(rows[0])}
    ${rows.length > 1 ? `<details><summary>其他未完成训练（${rows.length - 1}）</summary>${rows.slice(1).map(row).join('')}</details>` : ''}</section>`;
}

function difficultyReason(row) {
  if (!row.ready) return '先练正常题。本模块有 4 道近期客观作答或完成一次基准测试后，再按正确率选难度。';
  return row.mode === 'intensive' ? '近期正确率达到 80%，安排加强题。' : '近期正确率低于 80%，安排正常题巩固。';
}

function recommendationCard(rec) {
  const size = rec.plan.length;
  const targeted = size > 6 && rec.rows.some(row => row.targeted);
  return `<section class="card plan-card"><h2>本轮训练分配</h2>
    <p>每项最多参考最近 10 道客观题，文字自评另计。先给每个模块 1 题。加练时，最近至少答了 2 题且正确率低于 70% 的模块中，正确率最低的两项优先；并列按当天轮换顺序安排。</p>
    ${rec.rows.map(row => {
      const weight = size === 6 ? '本轮共 6 题，每个模块各练 1 题。'
        : !targeted ? '本轮按六个模块均分题量。'
        : row.targeted ? '近期正确率进入优先加练范围，每组 6 道追加题分到 2 题。'
        : row.priority ? '本轮已有两项优先加练，本项参与余下题目的轮换。' : '先保留覆盖题，再轮换分配余下题目。';
      const evidence = row.total ? `最近 ${row.total} 道客观题答对 ${row.correct} 道（${Math.round(100 * row.correct / row.total)}%）${row.fromBaseline ? `，含基准题 ${row.fromBaseline} 道` : ''}。` : '暂无客观作答。';
      const difficulty = rec.mode === 'adaptive' ? difficultyReason(row)
        : row.mode === 'random' ? '已手选随机，出题时在正常和加强之间抽取。' : `按你选择的${modes[row.mode][0]}难度出题。`;
      return `<details class="plan-row"><summary><strong>${moduleInfo[row.id][0]}</strong>
        <span>${row.count} 题 · ${Math.round(row.count / size * 1000) / 10}% · ${modes[row.mode][0]}</span></summary>
        ${row.previous ? `<p>上次同题量计划为 ${row.previous.count} 题、${modes[row.previous.mode][0]}难度。</p>` : ''}
        <p>${evidence}${weight}</p><p>${difficulty}</p></details>`;
    }).join('')}
    <small>展开模块可查看依据。计划在本轮开始时固定，下一轮会使用新记录。</small></section>`;
}

function dailyIntro() {
  displayedDaily = dailyRecommendation(dailyLength, history, dailyOptions.mode);
  return `${intro('日常综合训练', '先各练一次六个模块，再按近期客观题的错题比例安排加练。')}
    <fieldset class="card"><legend>本轮题量</legend><div class="choices mode-choices">
      ${dailyLengths.map(n => `<button class="choice" data-action="daily-length:${n}" aria-pressed="${n === dailyLength}">${n} 题</button>`).join('')}</div></fieldset>
    ${practiceOptions('daily', dailyOptions)}
    ${recommendationCard(displayedDaily)}
    ${dock(`<small>完成 ${dailyLength} 题或时间用尽时生成报告。</small>${button('start-daily', '开始日常训练')}`)}`;
}

function home() {
  const count = history.length;
  const answers = history.flatMap(report => report.attempts);
  const overall = summarize(answers);
  return `${intro('开始训练', '用几分钟练习六类认知任务，回看每一次训练表现。')}
  <section class="hero">
    <div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><b>✦</b><span></span><span></span><span></span></div>
    <div class="hero-content"><span class="eyebrow">工作记忆 · 专项训练</span><h2>口算训练</h2><p>选择题型和训练时长，按自己的节奏练习。</p>
    ${button('module:memory', '设置口算训练 <span aria-hidden="true">→</span>')}</div>
  </section>
  <div id="unfinished-training">${unfinishedTraining()}</div>
  <section class="card exercise-card"><div><h2>日常综合训练</h2>
    <p>从六个模块各一题开始，可选题量和时长。</p></div>
    ${button('go:daily', '设置日常训练')}</section>
  <section class="card exercise-card"><div><h2>综合测验</h2>
    <p>覆盖六个能力模块和四个文字专项，按表现调整难度。</p></div>
    ${button('go:assessment', '综合测验')}</section>
  ${!skipBaseline && !history.some(completedBaseline) ? `<section class="card exercise-card"><div><h2>可选基准测试</h2>
    <p>用 12 道客观题记录六项能力的训练起点。</p></div>
    ${button('go:baseline', '了解基准测试', 'secondary')}${button('skip-baseline', '暂时跳过', 'text')}</section>` : ''}
  <div class="stats home-stats"><div><small>训练次数</small><strong>${count}<em> 次</em></strong></div><div><small>累计答题</small><strong>${answers.length}<em> 题</em></strong></div><div><small>客观题正确率</small><strong>${overall.accuracy === null ? '—' : overall.accuracy + '%'}</strong></div></div>
  ${homeModulePicker()}`;
}
function assessmentIntro() {
  return `${intro('综合测验', '完成一轮后，查看各项表现、点评和本次用时。')}
    <section class="card assessment-intro"><h2>${assessmentLength} 道题</h2>
      <p>六个模块各做两道客观题，再做四道文字题。不限时，系统会记录用时。</p>
      <p>先做一轮正常难度的客观题，第二轮按同模块的答题结果调整。文字题完成后可以在报告里对照答案自评。</p>
      ${button('start-assessment', '开始测验')}</section>`;
}

function baselineIntro() {
  return `${intro('基准测试', '六个模块各做两道正常难度的客观题，记录这一次的训练起点。')}
    <section class="card assessment-intro"><h2>${baselineLength} 题 · 不限时</h2>
      <p>每次测同样的题型，可以暂停后继续。完成全部题目后，个人能力档案会采用这次基准，日常训练也会参考这次表现。</p>
      <p>你也可以直接训练，以后的客观作答同样会用于安排题量和难度。</p>
      ${button('start-baseline', '开始基准测试')} ${button('skip-baseline', '暂时跳过', 'text')}</section>`;
}

function free() {
  const cards = homeProjects.map(({ id, module, format }) => {
    const [name, , , color] = moduleInfo[module];
    const written = format === 'written';
    return `<button class="specialty-item" data-action="${written ? 'written' : 'module'}:${module}">
      ${icon(module, color)}<strong>${name}${written ? ' <small>文字训练</small>' : ''}</strong>
      <span class="specialty-arrow" aria-hidden="true">›</span><span class="specialty-note">${specialtyNotes[id]}</span></button>`;
  });
  return `${intro('专项训练', '记住一个数、找出一个错字，都需要许多神经元一起工作。选一项练习，看看你会用到哪些能力。')}
    <div id="unfinished-training">${unfinishedTraining()}</div>
    <div class="specialty-list">${cards.join('')}</div>`;
}
function trainingSettings() {
  const written = selectedFormat === 'written';
  const selected = settings.types?.length ?? 0;
  const memory = selectedModule === 'memory';
  const catalog = moduleTypes[selectedModule];
  const modeChoices = written ? {
    normal: ['正常', '短案例与明确任务'],
    intensive: ['加强', '多条件与证据取舍'],
    random: ['随机', '混合两档案例'],
  } : memory ? modes : choiceModes;
  const choices = catalog => Object.entries(catalog).map(([id, [label, sign]]) =>
    `<button class="choice" data-action="type:${id}" aria-pressed="${settings.types.includes(id)}"><b aria-hidden="true">${sign}</b>${label}</button>`).join('');
  return `<section class="intro"><button class="back" data-action="go:free">‹ 专项训练</button><h1>${written ? titleFor(selectedModule) + ' · 文字练习' : memory ? '口算与记忆设置' : titleFor(selectedModule) + '设置'}</h1><p>${written ? '先写下你的思路，提交后查看完整的参考答案。' : '选择想练习的题型、模式和时长。'}</p><small class="module-principle">${trainingPrinciples[selectedModule]}</small></section>
  ${!written && Object.hasOwn(writtenBank, selectedModule) ?
    `<section class="card exercise-card"><div><h2>文字练习</h2><p>用文字解释你的判断。</p></div>${button('written:' + selectedModule, '进入文字练习', 'secondary')}</section>` : ''}
  ${written ? '' : `<fieldset class="card"><legend>题型 <small>已选 ${selected} / ${Object.keys(catalog).length}</small></legend>
  ${memory ? `<p class="choice-label">多步运算</p><div class="choices operation-choices">${choices(operations)}</div>
  <p class="choice-label">方程与应用</p><div class="choices operation-choices">${choices(applications)}</div>
  <p class="choice-label">比例与数字记忆</p><div class="choices operation-choices">${choices(recall)}</div>`
    : `<div class="choices operation-choices">${choices(catalog)}</div>`}
  <div class="utilities">${button('types:all', '全选', 'text')}${button('types:none', '清空', 'text')}${button('types:invert', '反选', 'text')}</div></fieldset>`}
  <fieldset class="card"><legend>训练模式</legend><div class="choices mode-choices">${Object.entries(modeChoices).map(([id, [label, description]]) =>
    `<button class="choice" data-action="mode:${id}" aria-pressed="${settings.mode === id}"><strong>${label}</strong><small>${description}</small></button>`).join('')}</div></fieldset>
  <fieldset class="card"><legend>训练时长</legend><div class="choices duration-choices">${durationOptions.map(id =>
    `<button class="choice" data-action="duration:${id}" aria-pressed="${settings.duration === id}">${durations[id]}</button>`).join('')}</div></fieldset>
  ${dock(`<small aria-live="polite">${written ? `文字练习 · ${modeChoices[settings.mode][0]} · ${durations[settings.duration]}` : selected ? `已选 ${selected} 种题型 · ${modes[settings.mode][0]} · ${durations[settings.duration]}` : '请选择至少一种题型'}</small>
  ${button('start', '开始训练 <span aria-hidden="true">→</span>', 'primary', written || selected ? '' : 'disabled')}`)}`;
}

function preferencesPage() {
  return `${intro('偏好设置', '训练记录、训练设置和反馈偏好仅保存在这台设备的当前浏览器中。')}
    <div class="card preference-list">
    <label>答对音效<input type="checkbox" data-pref="sound" ${preferences.sound ? 'checked' : ''}></label>
    <label>答题动效<input type="checkbox" data-pref="motion" ${preferences.motion ? 'checked' : ''}></label>
    <label>报告自动生成 AI 点评<input type="checkbox" data-pref="aiFeedback" ${preferences.aiFeedback ? 'checked' : ''}></label>
    <p>开启后，每份新报告会把最后一道已提交的文字题及回答发送给 AI 服务。答题前可随时更改此设置。</p></div>
    <section class="card exercise-card"><div><h2>训练记录</h2><p id="history-status" role="status">可清除此浏览器中的训练历史。</p></div>
      ${button('ask-clear-history', '清除训练记录', 'danger')}</section>
    <dialog aria-labelledby="clear-history-title">
      <h2 id="clear-history-title">清除训练记录？</h2>
      <p>此操作会永久删除这个浏览器中的训练报告和未完成训练，并重置首页进度，训练设置和反馈偏好会保留。</p>
      <div class="paired">${button('cancel-clear-history', '取消', 'secondary', 'autofocus')}${button('clear-history', '确认清除', 'danger')}</div>
    </dialog>`;
}
const reportDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
function historyEntry(report, index, subtitle) {
  const { accuracy } = summarize(report.attempts);
  const module = reportModule(report);
  const badge = report.assessment ? '查看报告' : report.format === 'written' ? '回顾'
    : accuracy === null ? '—' : accuracy + '%';
  return `<button data-action="report:${index}">${icon(module, moduleInfo[module][3])}
    <span><strong>${reportTitle(report)}</strong><small>${subtitle}</small></span>
    <b>${badge} ›</b></button>`;
}

function trainingHistory() {
  const entries = history.flatMap((report, index) => report.assessment ? [] :
    historyEntry(report, index, `${reportDate.format(report.date)} · ${report.attempts.length} 题`));
  return `<details class="card history history-fold">
    <summary>训练记录 <small>${entries.length} 次</small></summary>
    ${entries.join('') || '<p>还没有训练记录。</p>'}
    </details>`;
}

function assessmentHistory(version = assessmentVersion) {
  const name = assessmentTitle(version);
  const entries = history.flatMap((report, index) => report.assessment === version
    ? historyEntry(report, index, `${reportDate.format(report.date)} · 用时 ${clock(report.elapsed)} · ${report.reason === 'complete' ? '已完成' : '未完成'}`)
    : []);
  return `<details class="card history history-fold assessment-history">
    <summary>${name} <small>${entries.length} 次</small></summary>
    ${entries.join('') || `<p>还没有${name}记录。</p>`}
    </details>`;
}

const assessmentNames = {
  memory: '心算与工作记忆',
  precision: '细节识别与错误监控',
  abstraction: '信息压缩与主干提取',
  reasoning: '因果推理与假设验证',
  decision: '问题解决与决策',
  articulation: '语言组织与表达',
};

let analyticsModule = 'memory';
let analyticsDays = 7;

function trainingAnalysis() {
  const data = analyzeTraining(history, analyticsModule, analyticsDays);
  const label = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' });
  return `<section class="card training-analysis" aria-labelledby="analytics-title">
    <h2 id="analytics-title">训练分析</h2>
    <div class="analytics-filters">
      <label>训练模块 <select id="analytics-module">${modules.map(([name, , id]) =>
        `<option value="${id}" ${id === analyticsModule ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
      <label>时间范围 <select id="analytics-days">${[7, 30].map(days =>
        `<option value="${days}" ${days === analyticsDays ? 'selected' : ''}>近 ${days} 天</option>`).join('')}</select></label>
    </div>
    <p>练习 ${data.activeDays} 天 · ${data.sessions} 场 · 作答 ${data.answers} 题</p>
    <h3>每日客观题正确率</h3>
    <p>按已提交的客观题计算。每天同时显示答对数和题数，方便判断波动是否来自题量较少。</p>
    ${data.answers ? `<ul class="analytics-trend">${data.buckets.map(day => {
      const rate = day.scored ? Math.round(day.correct * 100 / day.scored) : null;
      const date = label.format(day.date);
      return `<li><span>${date}</span>${rate === null ? '<span>—</span>' :
        `<progress max="100" value="${rate}" aria-label="${date} 正确率"></progress><span>${rate}% · ${day.correct}/${day.scored}</span>`}<small>${day.answers ? day.answers + ' 题' : '未练习'}</small></li>`;
    }).join('')}</ul>` : '<p>这段时间还没有这个模块的作答记录。</p>'}
    <h3>错题题型</h3>
    ${data.mistakes.length ? `<ul class="analytics-mistakes">${data.mistakes.map(item =>
      `<li><span>${moduleTypes[analyticsModule][item.type][0]} · 答错 ${item.wrong}/${item.total} 题</span>
      ${button('report:' + item.reportIndex, '查看最近错题报告', 'text')}</li>`).join('')}</ul>` : '<p>这段时间还没有可归类的错题。</p>'}
  </section>`;
}

function progress() {
  const scores = moduleScores(history);
  const { baseline, dimensions } = abilityProfile(history);
  const baselineScores = baseline ? assessmentResults(baseline.attempts).dimensions : [];
  return `${intro('个人中心', '查看各项训练表现与历史。')}
  <section class="training-section" aria-labelledby="personal-scores">
    <h2 id="personal-scores">个人能力档案</h2>
    <section class="card exercise-card"><div><h3>${baseline ? '最近完成的基准测试' : '尚未建立测试基准'}</h3>
      <p>${baseline ? reportDate.format(baseline.date) + ' · 12 题' : '可直接开始日常训练，也可以先测一次作为起点。'}</p></div>
      ${baseline ? button('report:' + history.indexOf(baseline), '查看基准报告', 'secondary') : ''}
      ${button('go:baseline', baseline ? '重新测验' : '基准测试', 'secondary')}</section>
    <h3>综合能力评估</h3>
    <p>累计评分满分 10。客观判分和已保存的文字自评按题等权平均。展开各模块可查看近期最多 10 道客观题和训练建议。</p>
    <div class="card assessment">${modules.map(([, , module]) => {
      const item = scores[module];
      const name = assessmentNames[module];
      const dim = dimensions[module];
      const base = baselineScores.find(row => row.module === module);
      const sources = [];
      if (item.total) sources.push(`客观题 ${item.objectiveScore}/10（${item.total} 题）`);
      if (item.selfCount) sources.push(`文字自评 ${item.selfScore}/10（${item.selfCount} 题）`);
      if (item.written > item.selfCount) sources.push(`${item.written - item.selfCount} 道文字题待自评`);
      const band = item.score >= 8 ? 'high' : item.score >= 7 ? 'mid' : 'low';
      return `<section class="assessment-row">
        <div class="assessment-label"><h3>${name}</h3>
        <strong class="module-score">${item.score === null ? '—' : `${item.score}<small>/10</small>`}</strong></div>
        ${item.score === null ? '<div class="assessment-track" aria-hidden="true"></div>' :
          `<progress class="assessment-track ${band}" aria-label="${name}" aria-valuetext="${item.score} 分，满分 10 分" max="10" value="${item.score}"></progress>`}
        <small>${sources.join(' · ') || '暂无训练评分'}</small>
        <details class="topic-scores profile-evidence"><summary>近期表现与训练依据</summary>
          <p>最近基准 ${base ? `${base.score}/10（答对 ${base.correct}/2）` : '待测'} · 累计练习 ${dim.sessions} 次 · 近 7 天练习 ${dim.weekDays} 天</p>
          <p>${dim.total ? `最近 ${dim.total} 道客观题答对 ${dim.correct} 道（${Math.round(100 * dim.correct / dim.total)}%），正常 ${dim.normal} 道，加强 ${dim.intensive} 道。` : '暂无近期客观作答。'}
          ${dim.averageSeconds === null ? '' : `平均作答 ${dim.averageSeconds.toFixed(1)} 秒。`}</p>
          ${dim.missedTypes.length ? `<p>近期错题 · ${dim.missedTypes.map(({ type, count }) => moduleTypes[module][type][0] + ' ' + count + ' 题').join('、')}</p>` : ''}
          <p>${difficultyReason(dim)}</p>
          ${dim.lastDate ? `<small>最近练习 ${reportDate.format(dim.lastDate)}</small>` : ''}
        </details>
        ${item.topics.length ? `<details class="topic-scores"><summary>题型评分</summary><ul>${item.topics.map(([type, result]) =>
          `<li><span>${moduleTypes[module][type][0]}</span><span>${result.correct} / ${result.total} 题 · <b>${Math.round(100 * result.correct / result.total) / 10}/10</b></span></li>`).join('')}</ul></details>` : ''}
      </section>`;
    }).join('')}</div>
  </section>
  ${trainingAnalysis()}
  ${assessmentHistory(baselineVersion)}
  ${assessmentHistory()}
  ${trainingHistory()}`;
}
function selfReview(checklist) {
  return `<details class="self-review"><summary>自评要点</summary>
    <ul>${checklist.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></details>`;
}

function assessmentForm(answer, index) {
  const marks = answer.selfAssessment;
  const score = selfAssessmentScore(answer);
  return `<form class="assessment-form" data-assessment-index="${index}">
    <h3>文字自评</h3><p>对照参考答案，逐项选择你做到的程度。</p>
    ${answer.checklist.map((criterion, criterionIndex) => `<label class="assessment-field">
      <span>${escapeHtml(criterion)}</span>
      <select name="criterion" required>
        <option value="">选择完成程度</option>
        ${['未体现', '部分体现', '充分体现'].map((label, value) =>
          `<option value="${value}" ${marks?.[criterionIndex] === value ? 'selected' : ''}>${value} · ${label}</option>`).join('')}
      </select></label>`).join('')}
    <div class="assessment-save"><button class="button secondary" type="submit">保存自评</button>
      <small role="status">${score === null ? '' : `已自评 ${Math.round(score * 10) / 10}/10`}</small></div>
  </form>`;
}

function writtenReport(attempts, module, indices = attempts.map((_, index) => index)) {
  return `<section class="card"><h2>文字作答回顾</h2>
  ${attempts.length ? attempts.map((answer, index) => `<details class="written-review">
    <summary>${escapeHtml(answer.title)} · ${escapeHtml(answer.domain)}</summary>
    ${writtenContext(answer) ? `<p class="case-context">${escapeHtml(writtenContext(answer))}</p>` : ''}
    <p class="case-prompt">${escapeHtml(answer.expression)}</p>
    <h3>你的回答</h3><p class="preserve-lines">${escapeHtml(answer.input)}</p>
    <h3>参考答案</h3><p class="preserve-lines">${escapeHtml(writtenReference(answer, answer.module ?? module))}</p>
    ${assessmentForm(answer, indices[index])}
    </details>`).join('') : '<p>本次训练没有已提交的文字答案。</p>'}</section>`;
}

function assessmentReview(attempts, version) {
  const result = assessmentResults(attempts);
  const { strength, practice } = result;
  const baseline = version === baselineVersion;
  return `<section class="card assessment"><div class="heading-row"><h2>综合评估</h2>
    <strong class="module-score">${result.score ?? '—'}${result.score === null ? '' : '<small>/10</small>'}</strong></div>
    <p>${attempts.length} / ${assessmentSize(version)} 题已提交 · ${baseline ? '基准分按本次客观题正确率计算。' : '总分按本次客观题正确率计算，文字题另可自评。'}</p>
    ${result.dimensions.map(item => `<div class="assessment-row">
      <div class="assessment-label"><h3>${assessmentNames[item.module]}</h3>
      <strong class="module-score">${item.score === null ? '—' : `${item.score}<small>/10</small>`}</strong></div>
      ${item.score === null ? '' : `<progress class="assessment-track ${item.score >= 8 ? 'high' : item.score >= 7 ? 'mid' : 'low'}"
        aria-label="${assessmentNames[item.module]}" max="10" value="${item.score}"></progress>`}
      <small>客观题答对 ${item.correct} / ${item.total} 题${item.advanced ? ` · 加强题答对 ${item.advancedCorrect} / ${item.advanced} 题` : ''}${item.written ? ' · 已提交文字题' : ''}</small>
    </div>`).join('')}
  </section>
  <section class="card assessment-comments"><h2>本次点评</h2>
    ${strength ? `<p><strong>本次答对较多</strong>　${strength.name}答对 ${strength.correct} / ${strength.total} 道客观题${strength.advancedCorrect ? '，其中包括加强题' : ''}。</p>` : ''}
    ${practice ? `<p><strong>下一次练习</strong>　可以先复盘${practice.name}中的「${practice.missedTopic}」，看清题目条件和错题解析，再做一道同类题。</p>` : ''}
    ${!strength && !practice ? '<p>提交客观题后，这里会显示基于结果的练习点评。</p>' : ''}
    ${baseline ? (completedBaseline(latest) ? '<p>已完成基准测试，此次结果可在能力档案中查看。</p>' : '<p>本次只记录已答题目。完成全部 12 题后才会更新基准。</p>')
      : !result.completed ? '<p>本次未完成，以上只汇总已提交的题目。</p>' : ''}
    <p>评估反映本次少量题目的作答表现，适合用于选择下一轮练习。</p>
  </section>`;
}

const feedbackRequests = new Map();

function reportFeedback(report, writtenAttempts) {
  if (!writtenAttempts.length) return '';
  const answer = writtenAttempts.at(-1);
  const pending = feedbackRequests.get(report.id);
  const message = report.aiFeedback?.text ?? pending ?? (preferences.aiFeedback
    ? '可为这份报告生成点评。' : '在偏好设置开启后，新报告会自动点评。');
  return `<section class="card ai-feedback" aria-labelledby="ai-feedback-title">
    <h2 id="ai-feedback-title">AI 点评</h2>
    <p>点评范围 · 最近一道文字题《${escapeHtml(answer.title)}》</p>
    <p class="preserve-lines" role="status">${escapeHtml(message)}</p>
    ${report.aiFeedback || pending === '正在生成点评…' ? '' : preferences.aiFeedback
      ? button('request-feedback', pending ? '重试点评' : '生成点评', 'secondary')
      : button('go:preferences', '前往偏好设置', 'secondary')}
  </section>`;
}

function report() {
  const { attempts, elapsed, reason } = latest;
  const module = reportModule(latest);
  const mixed = latest.format === 'mixed';
  const writtenAttempts = attempts.filter(answer => answer.rule === 'written.1');
  const { total, correct, accuracy } = summarize(attempts);
  const written = latest.format === 'written' || (mixed && total === 0 && writtenAttempts.length > 0);
  const average = attempts.length ? (attempts.reduce((sum, answer) => sum + answer.seconds, 0) / attempts.length).toFixed(1) : '—';
  const misses = attempts.filter(answer => answer.correct === false);
  return `<section class="intro"><div class="report-mark" aria-hidden="true">✓</div><h1>${latest.assessment ? assessmentTitle(latest.assessment) + '报告' : '训练报告'}</h1><p>${latest.assessment
    ? `${reportDate.format(latest.date)} · 用时 ${clock(elapsed)} · ${reason === 'complete' ? '已完成' : '未完成'}`
    : `${reportTitle(latest)} · ${reason === 'time' ? '计时结束' : reason === 'complete' ? '已完成' : '已结束训练'} · ${clock(elapsed)}`}</p></section>

  <section class="save-state" role="status">${notice}</section>
  ${reportFeedback(latest, writtenAttempts)}
  ${latest.assessment ? assessmentReview(attempts, latest.assessment) : ''}
  ${latest.daily ? `<section class="card"><h2>本轮进度</h2><p>已答 ${attempts.length} / ${latest.daily.length} 题 · 已练 ${new Set(attempts.map(a => a.module)).size} / 6 个模块</p></section>` : ''}
  ${latest.settings?.recommendation ? recommendationCard(latest.settings.recommendation) : ''}
  ${mixed && !written && writtenAttempts.length && !latest.assessment ? `<p class="save-state">已提交 ${total} 道客观题、${writtenAttempts.length} 道文字题。下方正确率只统计客观题。</p>` : ''}
  ${written ? `<div class="stats"><div><small>已提交</small><strong>${attempts.length}<em> 题</em></strong></div>
    <div><small>平均作答用时</small><strong>${average}<em>${attempts.length ? ' 秒' : ''}</em></strong></div></div>
    ${writtenReport(attempts, module)}` : `<div class="stats"><div><small>答对 / 已答</small><strong>${correct} / ${total}</strong></div><div><small>正确率</small><strong>${accuracy === null ? '—' : accuracy + '%'}</strong></div><div><small>平均答题用时</small><strong>${average}<em>${total ? ' 秒' : ''}</em></strong></div></div>
  ${total ? `<section class="card"><h2>题型表现</h2><div class="breakdown">${Object.entries(questionTypes).map(([type, [label]]) => {
    const row = summarize(attempts.filter(answer => answer.type === type));
    return row.total ? `<div><span>${label}</span><progress max="${row.total}" value="${row.correct}" aria-label="${label}正确题数"></progress><b>${row.correct} / ${row.total}</b></div>` : '';
  }).join('')}</div></section>` : ''}
  <section class="card"><h2>错题回顾</h2>${misses.length ? `<ul class="review">${misses.map(answer =>
    `<li><div><strong>${escapeHtml(answer.expression)}</strong>
      ${answer.explanation ? `<small>${escapeHtml(answer.explanation)}</small>` : ''}
      <small>正确答案 ${escapeHtml(answerLabel(answer, answer.value))}${answer.unit ? ' ' + escapeHtml(answer.unit) : ''} · 你的答案 ${escapeHtml(answerLabel(answer, answer.input))}</small></div></li>`).join('')}</ul>` :
    `<p>${total ? '本次训练没有错题。' : '本次训练没有已提交的答案。'}</p>`}</section>`}
  ${mixed && !written && writtenAttempts.length ? writtenReport(writtenAttempts, module,
    writtenAttempts.map(answer => attempts.indexOf(answer))) : ''}
  ${dock((latest.assessment === baselineVersion ? button('go:progress', '查看能力档案', 'secondary') : button('go:home', '返回首页', 'secondary')) + button(latest.assessment === baselineVersion ? 'go:baseline' : latest.assessment ? 'go:assessment' : latest.daily ? 'go:daily' : mixed ? 'repeat-home' : latest.projects?.length > 1 ? 'repeat-written' : (written ? 'written:' : 'module:') + module, '再练一轮'), true)}`;
}

const choiceLetters = ['A', 'B', 'C', 'D'];
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', '⌫'];

function exercise() {
  const choice = session.question.rule === 'choice.1';
  const written = session.question.rule === 'written.1';
  const title = session.daily ? '日常 · ' + titleFor(session.question.module) : session.assessment ? assessmentTitle(session.assessment) + ' · ' + titleFor(session.question.module) : session.plan ? '综合训练 · ' + titleFor(session.question.module)
    : session.projects?.length > 1 ? '综合文字训练' : titleFor(session.module);
  return `<main class="workout${written ? ' written-workout' : ''}" aria-label="${title}">

    <header class="workout-head">
      <button class="exit" data-action="exit" aria-label="退出训练">×</button>
      <div><div class="workout-label"><strong>${title}</strong><span id="counter"></span></div><progress id="timer-progress" aria-label="训练时间"></progress></div>
      <span class="timer" id="timer"></span>
    </header>
    ${written ? '<div class="written-panes"><p class="written-scroll-hint" id="written-scroll-hint">长题可在题目框内上下滑动</p>' : ''}
    <section class="question" tabindex="0" aria-label="当前题目"${written ? ' aria-describedby="written-scroll-hint"' : ''}><div><p id="question-instruction"></p><h1 id="expression" aria-live="polite"></h1>${written ? '<div id="written-context" class="written-context"></div>' : ''}</div></section>
    <div class="answer" id="answer" aria-label="你的答案"></div>
    ${written ? `<textarea id="written-answer" class="written-answer" autocomplete="off" enterkeyhint="done" aria-label="输入你的回答" placeholder="输入你的回答…" maxlength="${writtenLimit}"></textarea>`
      : choice ? `<div class="keypad choice-pad" role="group" aria-label="答案选项">${choiceLetters.map((letter, index) =>
      `<button type="button" data-action="option:${index}" aria-pressed="false"><b>${letter}</b><span></span></button>`).join('')}</div>`
      : `<div class="keypad" role="group" aria-label="数字键盘">${keys.map(key =>
        `<button type="button" data-action="key:${key}" aria-label="${key === '⌫' ? '退格' : key === '−' ? '负号' : key}">${key}</button>`).join('')}</div>`}
    ${written ? '</div>' : '<div class="feedback" id="feedback" role="status" aria-atomic="true"></div>'}
    ${button('submit', written ? '提交回答' : '确认答案', 'primary workout-action')}
    <dialog aria-labelledby="exit-title"><h2 id="exit-title">训练已暂停</h2><p id="pause-message">暂停并退出后，可以从这道题继续。结束训练会生成本次报告。</p>
      ${button('pause', '暂停并退出', 'primary pause-exit')}
      <div class="paired">${button('resume', '继续答题', 'secondary')}${button('finish', '结束并保存', 'secondary')}</div>
    </dialog>
  </main>`;
}
const screens = { home, free, daily: dailyIntro, baseline: baselineIntro, assessment: assessmentIntro, settings: trainingSettings, preferences: preferencesPage, progress, report };
function render() {
  document.documentElement.dataset.motion = preferences.motion ? 'on' : 'off';
  app.dataset.screen = screen;
  if (screen === 'exercise') {
    app.innerHTML = exercise();
    updateExercise();
    fitWrittenViewport();
    return;
  }
  app.innerHTML = `<aside class="rail">${brand}${navigation(screen)}</aside>
    <header class="mobile-header">${brand}</header><main class="page">${screens[screen]()}
    <div id="profile-status" class="save-state" role="status">${(screen !== 'report' && notice) || (memoryDrafts.size ? '浏览器无法保存训练进度，离开此页面后可能丢失。' : unsavedPreferences.size ? '部分偏好仅在当前页面生效。' : '')}</div></main>`;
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
  const elapsed = Math.floor(activeTime(session, performance.now()) / 1000);
  const limit = session.settings.duration;
  if (limit && elapsed >= limit) {
    finish('time');
    return;
  }
  const time = clock(limit ? limit - elapsed : elapsed);
  const timer = document.querySelector('#timer');
  if (timer.textContent !== time) timer.textContent = time;
  const bar = document.querySelector('#timer-progress');
  const target = session.assessment ? assessmentSize(session.assessment) : session.daily?.length;
  bar.hidden = !limit && !target;
  bar.max = target || limit || 1;
  bar.value = target ? session.attempts.length : elapsed;
  bar.setAttribute('aria-label', target ? '答题进度' : '训练时间');
}

function updateExercise() {
  const { question, input, attempts, evaluated, previewing } = session;
  const choice = question.rule === 'choice.1';
  const recallQuestion = question.rule === 'digits.1';
  const index = attempts.length + (evaluated ? 0 : 1);
  const target = session.assessment ? assessmentSize(session.assessment) : session.daily?.length;
  document.querySelector('#counter').textContent = '第 ' + index + (target ? ' / ' + target : '') + ' 题';
  if (question.rule === 'written.1') {
    updateWrittenExercise();
    updateTime();
    return;
  }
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
  action.textContent = evaluated ? target && index === target ? '查看报告' : '继续' : '确认答案';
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

function fitWrittenViewport() {
  const panel = app.querySelector('.written-workout');
  const viewport = window.visualViewport;
  if (!panel || !viewport) return;
  if (viewport.scale !== 1) return;
  panel.style.setProperty('--writing-viewport', viewport.height + 'px');
  panel.style.setProperty('--writing-top', viewport.offsetTop + 'px');
}
window.visualViewport?.addEventListener('resize', fitWrittenViewport);
window.visualViewport?.addEventListener('scroll', fitWrittenViewport);

async function requestFeedback(report) {
  const submitted = report.attempts.findLast(answer => answer.rule === 'written.1');
  if (!preferences.aiFeedback || !submitted || report.aiFeedback ||
    feedbackRequests.get(report.id) === '正在生成点评…') return;
  const refreshPanel = () => {
    if (screen !== 'report' || latest.id !== report.id) return;
    app.querySelector('.ai-feedback').outerHTML = reportFeedback(latest, latest.attempts.filter(a => a.rule === 'written.1'));
  };
  feedbackRequests.set(report.id, '正在生成点评…');
  refreshPanel();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  try {
    const response = await fetch('/api/feedback', {
      method: 'POST', signal: abort.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: submitted.id, answer: submitted.input }),
    });
    if (response.status === 429) {
      feedbackRequests.set(report.id, '点评请求较多，请稍后重试。');
      return;
    }
    if (!response.ok) throw new Error('Feedback unavailable');
    const result = await response.json();
    if (typeof result.feedback !== 'string' || !result.feedback.trim()) throw new Error('Empty feedback');
    refreshHistory();
    const current = history.find(item => item.id === report.id);
    if (!current) return;
    const updated = { ...current, aiFeedback: { questionId: submitted.id, text: result.feedback } };
    const index = unsavedReports.findIndex(item => item.id === report.id);
    if (writeReport(updated)) {
      if (index >= 0) unsavedReports.splice(index, 1);
    } else if (index >= 0) unsavedReports[index] = updated;
    else {
      feedbackRequests.set(report.id, '浏览器无法保存点评，请重试。');
      return;
    }
    if (latest?.id === report.id) latest = updated;
    refreshHistory();
    feedbackRequests.delete(report.id);
  } catch {
    feedbackRequests.set(report.id, '暂时无法生成 AI 点评，可以继续查看报告里的参考答案。');
  } finally {
    clearTimeout(timer);
    if (feedbackRequests.get(report.id) === '正在生成点评…') feedbackRequests.delete(report.id);
    refreshPanel();
  }
}

function updateWrittenExercise() {
  const { question, evaluated, input } = session;
  const answer = document.getElementById('written-answer');
  if (answer.value !== input) answer.value = input;
  answer.readOnly = Boolean(evaluated);
  const module = session.projects?.length > 1 ? titleFor(question.module) + ' · ' : '';
  document.getElementById('question-instruction').textContent = '文字练习 · ' + module + question.domain;
  document.getElementById('expression').textContent = question.title;
  document.getElementById('written-context').innerHTML =
    `${question.context ? `<p class="case-context">${escapeHtml(question.context)}</p>` : ''}
    <p class="case-prompt">${escapeHtml(question.expression)}</p>
    ${evaluated ? `<section class="written-reference" aria-labelledby="reference-title">
      <h2 id="reference-title" tabindex="-1">参考答案</h2>
      <p class="preserve-lines">${escapeHtml(question.reference)}</p>${selfReview(question.checklist)}
    </section>` : ''}`;
  document.getElementById('answer').innerHTML = evaluated
    ? button('show-reference', '查看参考答案 ↓', 'text reference-jump')
    : '用自己的话作答';
  const action = app.querySelector('[data-action="submit"]');
  action.textContent = evaluated ? session.assessment && session.attempts.length === assessmentLength ? '查看报告' : '下一题' : '提交回答';
  action.disabled = !evaluated && answerInput(question, input) === null;
}

function beginQuestion(question, now) {
  Object.assign(session, {
    question, input: '', evaluated: null,
    shown: now + (question.previewMs ?? 0), previewing: Boolean(question.previewMs),
  });
}

let displayedSecond;
function tick() {
  if (!session || session.activeSince === null) return;
  const now = activeTime(session, performance.now());
  if (session.previewing && now >= session.shown) {
    session.previewing = false;
    checkpoint();
    updateExercise();
  } else if (Math.floor(now / 1000) !== displayedSecond) {
    updateTime();
  }
  displayedSecond = Math.floor(now / 1000);
  if (session && now - lastCheckpoint >= 5000) checkpoint();
}

function makeSessionQuestion(configuration, attempts = [], previous) {
  const { projects, plan, daily, ...options } = configuration;
  if (daily && attempts.length >= daily.length) return null;
  const settings = configuration.assessment ? assessmentQuestionSettings(attempts, configuration.assessment)
    : daily ? homeQuestionSettings([daily[attempts.length]], 0,
      configuration.recommendation?.rows.find(row => row.id === daily[attempts.length])?.mode ?? configuration.mode)
    : plan ? homeQuestionSettings(plan, attempts.length, configuration.mode) : options;
  if (!settings) return null;
  if (projects?.length) settings.module = writtenModuleAt(projects, attempts.length);
  const reports = [...history].reverse();
  if (attempts.length) reports.push({ format: configuration.format, attempts });
  const question = makeQuestion(settings, reports, previous);
  return question ? { ...question, module: settings.module } : null;
}

function renderedAnswerType(question) {
  if (question.rule === 'written.1') return 'written';
  return question.rule === 'choice.1' ? 'choice' : 'numeric';
}

function start(configuration = { ...structuredClone(settings), module: selectedModule, format: selectedFormat }) {
  if (configuration.format === 'objective' && !configuration.types.length) return;
  refreshHistory();
  const question = makeSessionQuestion(configuration);
  if (!question) return;
  const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  openTraining(id, () => {
    session = { id, module: configuration.module, format: configuration.format,
      projects: configuration.projects, plan: configuration.plan, assessment: configuration.assessment,
      daily: configuration.daily, settings: configuration, attempts: [], advanceAfter: 0, elapsedMs: 0, activeSince: null };
    beginQuestion(question, 0);
    return session;
  });
}

async function openTraining(id, load) {
  if (opening || session) return;
  opening = true;
  const enter = () => {
    const draft = load();
    if (!draft) { go('home'); return; }
    session = draft;
    if (session.format !== 'written' && preferences.sound && globalThis.AudioContext) {
      try {
        audio ??= new AudioContext();
        audio.resume().catch(() => {});
      } catch { audio = undefined; }
    }
    session.activeSince = performance.now();
    checkpoint();
    go('exercise');
    if (!session) return;
    app.querySelector('.question').focus();
    ticker = setInterval(tick, 100);
  };
  try {
    if (navigator.locks) {
      await navigator.locks.request('neuron-gym:session:' + id, { ifAvailable: true }, async lock => {
        if (!lock) {
          notice = '这次训练正在另一个标签页中进行，请先在那里暂停。';
          render();
          return;
        }
        const closed = new Promise(resolve => { unlock = resolve; });
        enter();
        if (session) await closed;
      });
    } else enter();
  } finally { opening = false; }
}

function checkpoint() {
  const draft = snapshot(session, performance.now());
  const saved = writeDraft(draft);
  if (saved) memoryDrafts.delete(draft.id);
  else memoryDrafts.set(draft.id, draft);
  lastCheckpoint = draft.elapsedMs;
  return saved;
}

function stopClock() {
  if (!session) return;
  session.elapsedMs = activeTime(session, performance.now());
  session.activeSince = null;
  updateTime();
}

function askExit() {
  stopClock();
  if (!session) return;
  const saved = checkpoint();
  app.querySelector('dialog').showModal();
  if (!saved) document.getElementById('pause-message').textContent = '浏览器无法保存进度。可以在当前页面继续，刷新或关闭可能丢失训练。';
}

function closeSession() {
  clearInterval(ticker);
  session = undefined;
  unlock?.();
  unlock = undefined;
}

function pauseAndLeave() {
  stopClock();
  if (!session) return;
  checkpoint();
  closeSession();
  go('home');
}

function continueHere() {
  app.querySelector('dialog').close();
  session.activeSince = performance.now();
  tick();
}
function playCorrect() {
  if (!preferences.sound || audio?.state !== 'running') return;
  const time = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.setValueAtTime(660, time);
  oscillator.frequency.setValueAtTime(880, time + 0.06);
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.exponentialRampToValueAtTime(0.09, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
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
  checkpoint();
  updateExercise();
}
function submit() {
  if (!session || document.querySelector('dialog').open) return;
  updateTime();
  if (!session) return;
  const now = activeTime(session, performance.now());
  if (session.evaluated) {
    if (now < session.advanceAfter) return;
    const next = makeSessionQuestion(session.settings, session.attempts, session.question.expression);
    if (!next) {
      if (session.assessment || session.daily) finish('complete');
      return;
    }
    const replaceControls = (session.plan || session.assessment || session.daily) && (next.module !== session.question.module ||
      renderedAnswerType(next) !== renderedAnswerType(session.question));
    beginQuestion(next, now);
    checkpoint();
    if (replaceControls) {
      render();
      app.querySelector('.question')?.focus({ preventScroll: true });
      return;
    }
    app.querySelector('.question').scrollTop = 0;
    app.querySelector('.question').focus({ preventScroll: true });
  } else {
    if (session.previewing) return;
    const result = scoreAnswer(session.question, session.input, (now - session.shown) / 1000);
    if (!result) return;
    session.evaluated = result;
    session.attempts.push(result);
    session.advanceAfter = now + 330;
    checkpoint();
    if (session.evaluated.correct) playCorrect();
    if (session.question.rule === 'written.1') {
      document.getElementById('written-answer').blur();
      const pane = app.querySelector('.question');
      pane.scrollTop = 0;
      pane.focus({ preventScroll: true });
    }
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
  const date = Date.now();
  const elapsed = Math.floor(activeTime(session, performance.now()) / 1000);
  if (session.attempts.length === (session.assessment ? assessmentSize(session.assessment) : session.daily?.length)) reason = 'complete';
  latest = { id: session.id, daily: session.daily, settings: session.settings, module: session.module, format: session.format, assessment: session.assessment, projects: session.projects, plan: session.plan, attempts: session.attempts, date, reason,
    elapsed: reason === 'time' ? session.settings.duration : elapsed };
  if (writeReport(latest)) {
    removeDraft(session.id);
    notice = '已保存到此浏览器';
  } else {
    notice = '浏览器无法写入存储，记录仅保存在当前页面。';
    unsavedReports.push(latest);
  }
  refreshHistory();
  memoryDrafts.delete(session.id);
  closeSession();
  screen = 'report';
  render();
  window.scrollTo(0, 0);
  const heading = app.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  void requestFeedback(latest);
}
window.addEventListener('storage', event => {
  if (session && (event.key === null || (event.key === 'neuron-gym:draft:' + session.id && event.newValue === null))) {
    memoryDrafts.delete(session.id);
    closeSession();
    go('home');
  }
  if (isDraftKey(event.key)) {
    const section = document.getElementById('unfinished-training');
    if (section) {
      const open = section.querySelector('details')?.open;
      section.innerHTML = unfinishedTraining();
      if (open && section.querySelector('details')) section.querySelector('details').open = true;
    }
    return;
  }
  if (event.key === null || isHistoryKey(event.key)) {
    refreshHistory();
    const openFolds = [...app.querySelectorAll('.history-fold')].map(fold => fold.open);
    if (screen === 'home' || screen === 'progress' || screen === 'daily') render();
    app.querySelectorAll('.history-fold').forEach((fold, index) => { fold.open = openFolds[index] ?? false; });
  }
});

app.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control || control.disabled) return;
  const [action, value] = control.dataset.action.split(':');
  switch (action) {
    case 'go': go(value); return;
    case 'module':
    case 'written':
      selectedModule = value;
      selectedFormat = action === 'written' ? 'written' : 'objective';
      settings = selectedFormat === 'written'
        ? savedSettings.get('written:' + value) ?? readPracticeOptions('written:' + value)
        : savedSettings.get(value) ?? readModuleSettings(value);
      go('settings');
      return;
    case 'ask-clear-history': app.querySelector('dialog').showModal(); return;
    case 'cancel-clear-history': app.querySelector('dialog').close(); return;
    case 'clear-history': {
      const cleared = clearHistory();
      if (cleared) {
        unsavedReports.length = 0;
        memoryDrafts.clear();
        latest = undefined;
      }
      refreshHistory();
      app.querySelector('dialog').close();
      document.getElementById('history-status').textContent = cleared
        ? '已清除训练记录。'
        : '浏览器无法完成清除，请重试。';
      return;
    }
    case 'pick-project':
    case 'home-selection': {
      homeSelection = homeProjects.map(project => project.id).filter(id => {
        const selected = homeSelection.includes(id);
        if (action === 'pick-project') return id === value ? !selected : selected;
        return value === 'all' || (value === 'invert' && !selected);
      });
      for (const card of app.querySelectorAll('[data-action^="pick-project:"]')) {
        const selected = homeSelection.includes(card.dataset.action.split(':')[1]);
        card.setAttribute('aria-pressed', String(selected));
        card.querySelector('.tag').textContent = selected ? '已选' : '未选';
      }
      app.querySelector('[data-action="start-home"]').disabled = !homeSelection.length;
      document.getElementById('home-selection-status').textContent = homeStartCopy();
      savePreference('home-projects', homeSelection);
      return;
    }
    case 'daily-length': dailyLength = Number(value); render(); return;
    case 'daily-mode':
    case 'daily-duration':
    case 'home-mode':
    case 'home-duration': {
      const [scope, field] = action.split('-');
      const options = { ...(scope === 'daily' ? dailyOptions : homeOptions), [field]: field === 'duration' ? Number(value) : value };
      if (scope === 'daily') dailyOptions = options;
      else homeOptions = options;
      savePreference(scope + '-options', options);
      render();
      if (scope === 'home') app.querySelector('.practice-options').open = true;
      app.querySelector(`[data-action="${action}:${value}"]`).focus({ preventScroll: true });
      return;
    }
    case 'start-daily': {
      const daily = displayedDaily.plan;
      start({ ...dailyOptions, recommendation: displayedDaily, format: 'mixed', module: daily[0], daily });
      return;
    }
    case 'restore': openTraining(value, () => memoryDrafts.get(value) ?? readDraft(value)); return;
    case 'start-home':
    case 'repeat-home': {
      const plan = action === 'repeat-home' ? latest.plan : homeSelection;
      const first = homeQuestionSettings(plan, 0);
      if (first) start({ ...(action === 'repeat-home' ? latest.settings ?? { mode: 'random', duration: 0 } : homeOptions), format: 'mixed', module: first.module, plan: [...plan] });
      return;
    }
    case 'repeat-written': {
      const projects = latest.projects;
      if (projects.length) start({ mode: 'random', duration: 0, format: 'written', module: projects[0], projects: [...projects] });
      return;
    }
    case 'request-feedback': requestFeedback(latest); return;
    case 'show-reference': {
      const heading = document.getElementById('reference-title');
      const pane = app.querySelector('.question');
      pane.scrollIntoView({ block: 'nearest' });
      pane.scrollTop += heading.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
      heading.focus({ preventScroll: true });
      return;
    }
    case 'skip-baseline':
      skipBaseline = true;
      savePreference('baseline-skipped', true);
      go('home');
      return;
    case 'start-baseline': start({ assessment: baselineVersion, duration: 0, format: 'mixed', module: 'memory' }); return;
    case 'start-assessment': start({ assessment: assessmentVersion, duration: 0, format: 'mixed', module: 'memory' }); return;
    case 'start': start(); return;
    case 'exit': askExit(); return;
    case 'pause': pauseAndLeave(); return;
    case 'resume': continueHere(); return;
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
  if (selectedFormat === 'written') {
    savedSettings.set('written:' + selectedModule, settings);
    savePreference('written:' + selectedModule, settings);
  } else {
    savedSettings.set(selectedModule, settings);
    savePreference(settingsKey(selectedModule), settings);
  }
  const focused = document.activeElement === control;
  render();
  if (focused) app.querySelector(`[data-action="${control.dataset.action}"]`)?.focus({ preventScroll: true });
});
app.addEventListener('submit', event => {
  const form = event.target;
  if (!form.matches('.assessment-form')) return;
  event.preventDefault();
  const index = Number(form.dataset.assessmentIndex);
  const marks = new FormData(form).getAll('criterion').map(value => value === '' ? null : Number(value));
  const status = form.querySelector('[role="status"]');
  refreshHistory();
  const report = history.find(item => item.id === latest.id);
  const attempt = report?.attempts[index];
  const score = attempt ? selfAssessmentScore(attempt, marks) : null;
  if (score === null) {
    status.textContent = report ? '请选择每一项的完成程度。' : '当前记录已无法保存，请返回个人中心查看。';
    return;
  }
  const attempts = report.attempts.map((record, row) =>
    row === index ? { ...record, selfAssessment: marks } : record);
  const updated = { ...report, attempts };
  if (!writeReport(updated)) {
    status.textContent = '浏览器无法保存自评，请重试。';
    return;
  }
  const unsavedIndex = unsavedReports.findIndex(item => item.id === updated.id);
  if (unsavedIndex >= 0) unsavedReports.splice(unsavedIndex, 1);
  latest = updated;
  refreshHistory();
  status.textContent = `自评已保存 · ${Math.round(score * 10) / 10}/10`;
});
app.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'analytics-module' || id === 'analytics-days') {
    if (id === 'analytics-module') analyticsModule = value;
    else analyticsDays = Number(value);
    app.querySelector('.training-analysis').outerHTML = trainingAnalysis();
    document.getElementById(id).focus();
    return;
  }
  if (event.target.dataset.pref) {
    preferences = { ...preferences, [event.target.dataset.pref]: event.target.checked };
    savePreference('preferences', preferences);
    document.documentElement.dataset.motion = preferences.motion ? 'on' : 'off';
  }
});
app.addEventListener('input', event => {
  if (event.target.id !== 'written-answer' || !session || session.evaluated) return;
  session.input = event.target.value;
  checkpoint();
  app.querySelector('[data-action="submit"]').disabled = answerInput(session.question, session.input) === null;
});
window.addEventListener('keydown', event => {
  if (!session || document.querySelector('dialog').open || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (event.isComposing || event.keyCode === 229) return;
  if (event.target.id === 'written-answer' && key !== 'Escape') {
    if (key === 'Enter' && !event.shiftKey && matchMedia('(max-width: 899px) and (pointer: coarse)').matches) {
      event.preventDefault();
      event.target.blur();
    }
    return;
  }
  if (session.question.rule === 'written.1' && key !== 'Escape') return;
  if (/^\d$/.test(key) || key === 'Backspace' || key === '-') {
    event.preventDefault();
    enterKey(key === 'Backspace' ? '⌫' : key === '-' ? '−' : key);
  } else if (key === 'Enter' && (!event.target.closest?.('button') ||
    event.target.closest('.keypad:not(.choice-pad), [data-action="submit"]'))) {
    event.preventDefault();
    if (!event.repeat) submit();
  } else if (key === 'Escape') {
    event.preventDefault();
    askExit();
  }
});
app.addEventListener('cancel', event => {
  if (session && event.target.matches('dialog')) {
    event.preventDefault();
    continueHere();
  }
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session) pauseAndLeave();
});
window.addEventListener('pagehide', () => { if (session) pauseAndLeave(); });
render();
