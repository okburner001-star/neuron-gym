const symbols = {
  home: '⌂', free: '◈', progress: '▥', preferences: '⚙',
  memory: '⊞', precision: '◎', abstraction: '◇',
  reasoning: '⌘', decision: '⇄', articulation: '▤',
};

export const icon = (name, color = '') =>
  `<span aria-hidden="true" class="icon ${color}">${symbols[name]}</span>`;
export const button = (action, label, style = 'primary', extra = '') =>
  `<button type="button" class="button ${style}" data-action="${action}" ${extra}>${label}</button>`;
export const brand =
  '<div class="brand"><span class="brand-mark" aria-hidden="true">✦</span><div><strong>Neuron Gym</strong><small>神经元激活训练</small></div></div>';

const tabs = [
  ['home', '首页'], ['free', '专项训练'], ['progress', '个人中心'], ['preferences', '偏好设置'],
];
const activeTab = { daily: 'home', baseline: 'home', assessment: 'home', settings: 'free', report: 'progress' };
export function navigation(screen) {
  return `<nav aria-label="主导航">${tabs.map(([id, label]) => {
    const active = id === (activeTab[screen] ?? screen);
    return `<button data-action="go:${id}" ${active ? 'aria-current="page"' : ''}>${icon(id)}<span>${label}</span></button>`;
  }).join('')}</nav>`;
}

export const intro = (title, description, prefix = '') =>
  `<section class="intro">${prefix}<h1>${title}</h1><p>${description}</p></section>`;
export const dock = (content, paired = false) =>
  `<footer class="action-dock"><div${paired ? ' class="paired"' : ''}>${content}</div></footer>`;
