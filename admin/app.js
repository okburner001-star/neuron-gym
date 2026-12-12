const $ = id => document.getElementById(id);
let state;
let reviewed;
const short = id => id === 'builtin' ? '内置题库' : id.slice(0, 12);
const controls = ['import', 'review', 'approve', 'publish', 'rollback'];

async function api(data) {
  const response = await fetch('/admin/api', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : undefined);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function updateControls(busy = false) {
  for (const id of controls) $(id).disabled = busy;
  $('review').disabled ||= !$('draft').value;
  $('approve').disabled ||= !reviewed || state.drafts.some(draft => draft.id === reviewed && draft.approved);
  $('publish').disabled ||= !reviewed || !state.drafts.some(draft => draft.id === reviewed && draft.approved);
  $('rollback').disabled ||= !state || state.active === $('version').value;
}

async function refresh(preferred = $('draft').value) {
  state = await api();
  $('draft').replaceChildren(...state.drafts.map(({ id, approved }) =>
    new Option(short(id) + (approved ? ' · 已审核' : ' · 待审核'), id)));
  if (state.drafts.some(draft => draft.id === preferred)) $('draft').value = preferred;
  $('version').replaceChildren(...state.versions.map(id => new Option(short(id), id)));
  $('version').value = state.active;
  $('active').textContent = '当前本机版本 ' + short(state.active);
}

function showQuestions(items) {
  $('preview').replaceChildren(...items.map(item => {
    const article = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = item.title;
    const content = document.createElement('p');
    content.textContent = [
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
    updateControls(true);
    $('status').textContent = '正在处理…';
    try { await callback(); }
    catch (error) { $('status').textContent = error.message; }
    finally { updateControls(); }
  });
}

$('draft').addEventListener('change', () => { resetReview(); updateControls(); });
$('version').addEventListener('change', () => updateControls());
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

updateControls(true);
refresh().catch(error => { $('status').textContent = error.message; }).finally(() => updateControls());
