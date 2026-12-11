# Neuron Gym — Project Development Brief

## 1. 项目目标

开发一个个性化认知训练 Web App，帮助用户持续训练不同的认知能力，通过评分、反馈和长期数据分析，识别薄弱项并制定个性化训练方案。

产品不是传统的闯关游戏，而是一个个人认知健身房。

## 2. 项目初始化与 GitHub

- 创建独立项目，命名为 `neuron-gym`。
- 初始化 Git，并创建 GitHub Private Repository。
- 从开发第一天开始使用 GitHub 管理代码。
- 每完成一个功能或开发阶段，进行 commit 和 push。
- 不覆盖其他已有项目。
- 不将 API Key、用户隐私数据及其他敏感信息上传至 GitHub。

## 3. 技术架构

建议使用：

- Next.js
- React
- TypeScript
- Tailwind CSS
- Motion（交互动效）
- Web Audio API（音效）
- Vercel（后续部署）

如有更合适的技术方案，可以提出建议，但不要擅自增加系统复杂度。

LLM API 必须放在最后一个开发阶段接入。前期所有客观题训练、评分、自适应难度和数据统计均不依赖 LLM。

## 4. 六大认知训练模块

### Working Memory — 工作记忆

- 基础口算
- 多步骤运算
- 缺失数字
- 连续累加
- 数字拆解
- 百分比与比例
- 近似估算
- 大小判断
- 目标数字
- 实际场景计算
- 瞬时计算
- 数字序列记忆
- 倒序记忆
- 空间记忆
- N-back
- 信息重组
- 听觉记忆
- 双任务处理

### Precision — 细节识别

- 视觉差异识别
- 符号搜索
- 文字纠错
- 规则检查
- 信息一致性检查
- 逻辑矛盾识别
- 变化识别
- 数字核验

优先设计不需要纸笔、适合手机操作的训练形式。

### Abstraction — 抽象归纳

- 信息压缩
- 核心观点提取
- 信息分类
- 共同规律识别
- 概念归纳
- 区分主要与次要信息

### Reasoning — 逻辑推理

- 因果推理
- 假设验证
- 逻辑漏洞识别
- 概率判断
- 逆向推理
- 事实与推测区分
- 验证方案设计

### Decision Making — 决策能力

- 资源分配
- 成本收益分析
- 优先级判断
- 风险评估
- 止损机制
- 现实场景问题解决

### Articulation — 表达能力

- 即兴表达
- 概念解释
- 观点论证
- 结构化表达
- 故事组织
- 复杂信息的简单表达

以上为长期题型规划，不要求第一版全部实现。

## 5. 训练模式

### Daily Training

根据用户的认知档案自动生成综合训练。

- 覆盖六大认知模块。
- 根据薄弱项调整训练权重。
- 保持对优势能力的训练。
- 支持不同训练时长。

### Free Training

用户可以独立进入任意训练模块及其子项目，例如只进行口算训练。

每个训练项目支持：

- 正常：根据用户当前水平匹配难度。
- 加强：针对薄弱项提高训练负荷。
- 随机：在所选题型范围内随机调整难度及顺序。

题型必须支持多选，而不是单选。

- 默认全选。
- 支持全选、清空、反选。
- 记住上一次的选择。
- 支持计时训练和无限自由刷题。
- 随时退出并保存训练记录。

综合训练和自由训练共享用户数据。

## 6. 个性化系统

首次进入 App 时，用户可以进行基准能力测试。

系统建立个人认知档案，记录：

- 各模块评分
- 各子题型评分
- 准确率
- 反应时间
- 题目难度
- 错误类型
- 历史表现
- 训练频率

使用规则驱动的自适应引擎，动态调整训练内容、难度及权重。

区分单题评分、单次训练评分和长期能力评分。

不能将单一题型的表现直接等同于整个认知模块的能力。评分属于训练表现指标，不是医学诊断或标准化智力测试。

## 7. 题库与可扩展架构

采用 Content-driven Architecture 和模块化题型架构。

以下内容必须与 App 核心代码解耦：

- Question Bank
- Question Templates
- Training Rules
- Prompt Library
- Scoring Rubrics

支持：

- 程序动态生成题目。
- 固定精选题库。
- 后续 AI 动态生成题目。
- JSON / CSV 内容导入。
- 题库版本管理。
- 评分标准版本管理。
- 内容审核与测试。
- 发布与回滚。
- 新题型复用已有交互组件。

预留管理员后台，使未来更新题目、生成参数和评分规则时，不需要重新部署整个 App。

新增完全不同的交互机制时，允许通过独立组件扩展。

## 8. UI/UX 设计规范

### 设计方向

Duolingo 的交互体验 + iOS 的浅色视觉语言。

设计关键词：

Minimal / Clean / Tactile / Playful / Focused

- Mobile First。
- 同时适配桌面浏览器。
- 灰白色为主要配色。
- 清晰的字体层级。
- 适当留白与圆角。
- 不使用幼稚的卡通元素。
- 不使用排行榜、生命值或强制闯关机制。

### 初始配色

- Background: #F2F2F7
- Surface: #FFFFFF
- Border: #E5E5EA
- Primary: #1C1C1E
- Secondary: #8E8E93
- Success: #34C759
- Error: #FF3B30
- Accent: #007AFF

彩色主要用于功能反馈。

### Stable Layout — 强制交互规范

所有核心操作区域的位置必须保持稳定。

- 确认、继续、退出按钮位置固定。
- 数字键盘位置固定。
- 按钮文字变化不影响按钮尺寸。
- 题目内容变化不推动操作区域。
- 正确、错误及解释信息使用预留反馈区域。
- 长题目可以在独立内容区域滚动。
- 动效不得导致布局偏移。
- 考虑移动浏览器地址栏、虚拟键盘及安全区域。
- 防止连续点击造成误提交。

用户连续刷题时应能够形成肌肉记忆。

### 游戏反馈

- 答对时提供简短、清脆、有爽感的音效和动效。
- 答错时提供清晰反馈，不进行惩罚。
- 保持连续答题节奏。
- 支持关闭音效和动效。
- 不使用过度刺激的游戏化机制。

## 9. 页面规划

- Home
- Onboarding
- Baseline Assessment
- Daily Training
- Free Training
- Exercise Selection
- Training Settings
- Exercise
- Session Report
- Progress
- Review
- Profile & Settings
- Admin / Content Management

## 10. 开发阶段

### Phase 0 — UI/UX Design & Prototype

建立信息架构、用户流程、Design System、响应式布局及可交互原型。

### Phase 1 — Foundation

公共组件、本地存储及静态部署准备。用户打开网页即可训练，无需注册或登录。训练报告、口算设置和偏好默认保存在当前浏览器。

### Phase 2 — Exercise Engine

六大模块、基础题型、程序化出题及客观题评分。

### Phase 3 — Training System

综合训练、自由训练、多选题型、训练模式及计时功能。

### Phase 4 — Personalization

基准测试、认知档案、自适应训练引擎。

### Phase 5 — Analytics

历史记录、能力趋势、错误分析及训练报告。

### Phase 6 — Content Management

题库后台、内容导入、版本管理及审核机制。

### Phase 7 — Experience Refinement

视觉优化、音效、动效、性能及移动端体验测试。

### Phase 8 — LLM Integration

最后才接入 LLM API。

预留可替换的 AI Provider 接口，实现动态出题、开放题评分、思维分析及个性化反馈。

不提前绑定任何模型供应商。

## 11. 项目文档与开发管理

在 GitHub Repository 中建立并持续维护：

- README.md
- AGENTS.md
- docs/PRODUCT_SPEC.md
- docs/ROADMAP.md
- docs/DESIGN_SYSTEM.md
- docs/ARCHITECTURE.md
- docs/EXERCISE_SPEC.md
- docs/SCORING_SYSTEM.md
- docs/CHANGELOG.md
- docs/DEVELOPMENT_STATUS.md

每次开发结束后，更新项目进度、已完成事项、待完成事项及重要技术决策，使其他 AI Agent 可以继续开发，而不需要重新了解整个项目。

## 12. 现在开始执行

1. 检查开发环境及 GitHub 登录状态。
2. 初始化独立项目及 GitHub Repository。
3. 将上述需求整理为项目文档。
4. 建立开发路线及任务清单。
5. 开始 Phase 0。
6. 实现可在浏览器运行的 UI 原型。
7. 优先展示首页、自由训练入口、口算设置、答题页面及训练报告。
8. 验证手机和桌面布局，尤其是按钮位置稳定性。
9. 完成测试、commit 和 push。
10. 向我展示实际运行结果，等待 UI/UX 审核后再进入 Phase 1。

不要一次性开发所有阶段。逐步实现、测试、审核和迭代。
