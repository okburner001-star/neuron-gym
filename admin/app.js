const $ = id => document.getElementById(id);
let state;
let reviewed;
const short = id => id === 'builtin' ? '内置题库' : id.slice(0, 12);
const controls = ['generate', 'import', 'review', 'approve', 'publish', 'rollback', 'publish-public', 'rollback-public', 'public-status', 'deploy-current'];
let busy = false;
let liveVersion;

async function api(data) {
  const response = await fetch('/admin/api', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : undefined);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function updateControls() {
  for (const id of controls) $(id).disabled = busy;
  $('review').disabled ||= !$('draft').value;
  $('approve').disabled ||= !reviewed || state.drafts.some(draft => draft.id === reviewed && draft.approved);
  $('publish').disabled ||= !reviewed || !state.drafts.some(draft => draft.id === reviewed && draft.approved);
  $('rollback').disabled ||= !state || state.active === $('version').value;
  $('publish-public').disabled = $('publish').disabled;
  $('rollback-public').disabled ||= !state || liveVersion === $('version').value;
  $('deploy-current').disabled ||= !state;
  $('generate').disabled ||= !state;
  for (const id of ['format', 'module', 'topic', 'difficulty', 'count']) $('generate-' + id).disabled = busy || !state;
  $('draft').disabled = busy || !state;
  $('version').disabled = busy || !state;
}

async function refresh(preferred = $('draft').value) {
  state = await api();
  updateGenerationModules();
  $('draft').replaceChildren(...state.drafts.map(({ id, approved }) =>
    new Option(short(id) + (approved ? ' · 已审核' : ' · 待审核'), id)));
  if (state.drafts.some(draft => draft.id === preferred)) $('draft').value = preferred;
  $('version').replaceChildren(...state.versions.map(id => new Option(short(id), id)));
  $('version').value = state.active;
  $('active').textContent = '当前本机版本 ' + short(state.active);
}

function updateGenerationTopics() {
  const objective = $('generate-format').value === 'objective';
  $('generate-topic-field').hidden = !objective;
  const module = state?.generation.find(item => item.id === $('generate-module').value);
  const current = $('generate-topic').value;
  $('generate-topic').replaceChildren(...(module?.topics ?? []).map(item => new Option(item.name, item.id)));
  if (module?.topics.some(item => item.id === current)) $('generate-topic').value = current;
}

function updateGenerationModules() {
  const objective = $('generate-format').value === 'objective';
  const current = $('generate-module').value;
  const allowed = state?.generation.filter(item => objective || item.written) ?? [];
  $('generate-module').replaceChildren(...allowed.map(item => new Option(item.name, item.id)));
  if (allowed.some(item => item.id === current)) $('generate-module').value = current;
  updateGenerationTopics();
}

$('generate-format').addEventListener('change', updateGenerationModules);
$('generate-module').addEventListener('change', updateGenerationTopics);

function showQuestions(items) {
  $('preview').replaceChildren(...items.map(item => {
    const article = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = item.format === 'objective' ? '客观选择题 · ' + item.type : item.title;
    const content = document.createElement('p');
    content.textContent = item.format === 'objective' ? [
      `${item.id} · ${item.module} · ${item.difficulty === 2 ? '正常' : '加强'}`,
      item.prompt, '正确答案\n' + item.answer,
      '干扰选项\n' + item.distractors.map(option => '• ' + option).join('\n'),
      '解析\n' + item.explanation,
    ].join('\n\n') : [
      `${item.id} · ${item.module} · ${item.domain} · ${item.difficulty === 2 ? '正常' : '加强'}`,
      item.context, item.prompt, '参考答案\n' + item.reference,
      '自评要点\n' + item.checklist.map(point => '• ' + point).join('\n'),
    ].join('\n\n');
    article.append(title, content);
    return article;
  }));
}

function resetReview() {
  reviewed = undefined;
  $('preview').replaceChildren();
  $('review-actions').hidden = true;
}

async function preview(id) {
  resetReview();
  const result = await api({ command: 'review', id });
  if ($('draft').value !== id) return;
  reviewed = id;
  showQuestions(result.items);
  $('review-actions').hidden = false;
  $('status').textContent = `已加载 ${result.items.length} 道题供审核。`;
}

function bind(id, callback) {
  $(id).addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    updateControls();
    $('status').textContent = '正在处理…';
    try { await callback(); }
    catch (error) { $('status').textContent = error.message; }
    finally { busy = false; updateControls(); }
  });
}

$('draft').addEventListener('change', () => { resetReview(); updateControls(); });
$('version').addEventListener('change', () => updateControls());
$('objective-template').addEventListener('click', () => {
  const csv = '\uFEFFid,module,difficulty,type,prompt,answer,distractors,explanation\n' +
    'sample-check,precision,2,check,编号须由两个大写字母组成。哪项符合？,AB,Ab|123|ABC,AB 恰好是两个大写字母。\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'neuron-gym-objective-template.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
bind('generate', async () => {
  $('status').textContent = '正在生成草稿，题量较多时可能需要几分钟。';
  const result = await api({
    command: 'generate', format: $('generate-format').value, module: $('generate-module').value,
    type: $('generate-topic').value, difficulty: Number($('generate-difficulty').value),
    count: Number($('generate-count').value),
  });
  await refresh(result.id);
  await preview(result.id);
});
bind('import', async () => {
  const file = $('file').files[0];
  if (!file) throw new Error('请先选择文件。');
  if (file.size > 5 * 1024 * 1024) throw new Error('请选择不超过 5 MB 的文件。');
  const result = await api({ command: 'import', format: file.name.split('.').at(-1).toLowerCase(), source: await file.text() });
  await refresh(result.id);
  await preview(result.id);
});
bind('review', () => preview($('draft').value));
bind('approve', async () => {
  await api({ command: 'approve', id: reviewed });
  await refresh(reviewed);
  $('status').textContent = '草稿已审核，可以发布。';
});
bind('publish', async () => {
  const result = await api({ command: 'publish', id: reviewed });
  resetReview();
  await refresh();
  $('status').textContent = '已发布到本机。' + result.message;
});
bind('rollback', async () => {
  const result = await api({ command: 'rollback', id: $('version').value });
  resetReview();
  await refresh();
  $('status').textContent = '已回滚本机题库。' + result.message;
});

function showPublic(result) {
  liveVersion = result.version;
  $('public-result').textContent = result.version
    ? '当前公网版本 ' + short(result.version) + (result.deployment ? ' · 部署 ' + result.deployment : '')
    : '公网尚未提供可核对的题库版本。';
}

async function deploy(command, id, confirmation) {
  if (!window.confirm(confirmation)) {
    $('status').textContent = '已取消。';
    return;
  }
  $('status').textContent = '正在构建并部署到 Cloudflare，请保持页面打开。';
  try {
    const result = await api({ command, id });
    showPublic(result);
    $('status').textContent = '部署成功，已核对公网题库文件。';
  } finally {
    resetReview();
    await refresh();
  }
}

bind('publish-public', () => deploy('publish-public', reviewed, '将已审核的草稿发布到 Neuron Gym 正式站点？'));
bind('rollback-public', () => deploy('rollback-public', $('version').value, '将正式站点题库恢复到所选版本？'));
bind('deploy-current', () => deploy('deploy-current', state.active, '将当前本机题库部署到正式站点？'));
bind('public-status', async () => {
  showPublic(await api({ command: 'public-status' }));
  $('status').textContent = '公网状态已刷新。';
});

busy = true;
updateControls();
refresh().catch(error => { $('status').textContent = error.message; })
  .finally(() => { busy = false; updateControls(); });
