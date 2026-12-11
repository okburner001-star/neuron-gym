# Neuron Gym（神经元激活训练）

个性化认知训练 Web App。手机和电脑都可体验六个认知模块，训练数据保存在当前浏览器。打开网页即可训练。

## 本地运行

需要 Node.js 20 或以上。项目无第三方运行依赖。

```sh
npm run dev
npm test
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)。如端口被占用，可用 `PORT=3001 npm run dev`。开发服务器只监听本机。

从首页或「自由训练」选择模块。口算和记忆题支持屏幕数字键盘，选择题可点击选项或按数字键 1–4。使用回车确认或继续。选择不限时可一直练习，通过左上角退出并保存训练。

训练报告、模块设置和反馈偏好仅保存在当前浏览器、当前网站。切换设备、浏览器或域名时会使用各自的数据。可在「偏好设置 → 清除训练记录」删除训练报告并重置首页进度，模块设置和反馈偏好会保留。

## 静态部署

运行 `npm run build` 生成 `dist/`。仓库随附 Vercel 静态构建配置。部署只需静态文件，不需要数据库、认证服务或环境变量。

## 项目文档

- [产品需求](docs/PRODUCT_SPEC.md)
- [开发路线](docs/ROADMAP.md)
- [项目架构与本地存储](docs/ARCHITECTURE.md)
- [设计规范](docs/DESIGN_SYSTEM.md)
- [题型规范](docs/EXERCISE_SPEC.md)
- [评分口径](docs/SCORING_SYSTEM.md)
- [开发状态](docs/DEVELOPMENT_STATUS.md)
- [变更记录](docs/CHANGELOG.md)
- [协作规范](AGENTS.md)
