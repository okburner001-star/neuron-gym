# Neuron Gym（神经元激活训练）

个性化认知训练 Web App。当前版本提供手机和电脑端的基础口算流程，以及独立账户、数据库存储和访客体验。

## 本地运行

需要 Node.js 20 或以上。首次安装需要访问 npm registry。

```sh
npm ci
npm run dev
npm test
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)。如端口被占用，可用 `PORT=3001 npm run dev`。服务器只监听本机。数据库默认位于 `.data/neuron.sqlite`，可用 `NEURON_GYM_DB` 指定路径。

从首页选择口算训练，也可以从「自由训练」进入。可在屏幕键盘或实体键盘答题，使用回车确认或继续。选择不限时可一直练习，通过左上角退出并保存训练。

在「偏好设置 → 登录或注册」创建本地账户。登录后的新训练报告、口算设置和反馈偏好属于该账户。访客数据仍保存在当前浏览器。退出登录后可继续体验访客模式。此版本没有邮箱验证或找回密码的流程。

## 项目文档

- [产品需求](docs/PRODUCT_SPEC.md)
- [开发路线](docs/ROADMAP.md)
- [项目架构与账户隔离](docs/ARCHITECTURE.md)
- [设计规范](docs/DESIGN_SYSTEM.md)
- [题型规范](docs/EXERCISE_SPEC.md)
- [评分口径](docs/SCORING_SYSTEM.md)
- [开发状态](docs/DEVELOPMENT_STATUS.md)
- [变更记录](docs/CHANGELOG.md)
- [协作规范](AGENTS.md)
