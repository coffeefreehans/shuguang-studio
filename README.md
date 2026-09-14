# Rednote Studio · 小红书 AI 内容运营工作台

面向小红书创作者、品牌运营、代运营团队的 **AI 内容运营工作台**。用户输入账号定位、赛道与产品信息，系统生成选题与笔记，整理成发布包，发布后手动回填数据并复盘优化。

这是 **单仓库 Open Core** 项目：一套代码、一条产品主线。**免费版**（开源、可自部署、完整可用）面向所有用户；Pro / Team 通过云端订阅解锁更多额度、批量生成、发布队列、高级复盘与团队协作。**没有第二套产品需要维护。**

## 产品闭环

```
创建账号档案
→ 生成选题
→ 生成笔记（标题/正文/封面/标签/评论引导）
→ 编辑保存到内容库
→ 生成发布包
→ 复制内容到小红书发布（半自动，用户确认）
→ 回填发布数据
→ 复盘查看指标
```

## AI 工作台（11 个运营工具）

「AI 工作台」把上面的闭环拆成 11 个可独立运行、又能互相跳转的工具，按五个阶段组织：

| 阶段 | 工具 | 职责 |
|---|---|---|
| 总控 | 起号总控 | 判断当前卡点（阶段判定），路由到具体工具 |
| 策划 | 账号定位 | 拆解赛道、人设、内容支柱与增长路径 |
| 策划 | 热点选题 | 榜单热帖改写 + 常青需求，输出带机会分的选题 |
| 策划 | 关键词埋词 | 核心/长尾/场景/人群词布局，覆盖标题/首句/正文/标签/评论区 |
| 创作 | 爆款标题 | 批量候选 + 四维评分（钩子/长度/情绪/具体）筛选 |
| 创作 | 笔记写作 | 正文框架 + 完整笔记生成，可存入内容库 |
| 制作 | 封面制作 | 卖点提炼、主文案候选与视觉风格方案，可渲染成图 |
| 制作 | 图文排版 | 把笔记拆成 3:4 多页图文结构，可导出 PNG |
| 制作 | AI 配图 | 分页提示词与系列视觉素材 |
| 增长 | 账号体检 | 六维加权评分（定位/储备/节奏/执行/数据/合规） |
| 增长 | 笔记复盘 | 对照基准线定位问题环节，沉淀可复用规律 |

实现要点：

- **双通道生成**：每个工具都有本地确定性引擎（免 Key、同输入同输出），接入 LLM 时由 `normalize*` 函数把模型返回的 JSON 合并到本地基线上——模型只补文字解读，分数与结构始终以本地计算为准，接口失败自动回退本地结果。
- **工作流串联**：总控 / 体检 / 复盘发现的问题会带预填输入直接跳到对应修复工具（如低点赞率 → 标题工具；选题 → 埋词 → 写作）。
- **成品渲染**：封面与排版方案可通过 `POST /api/render` 用服务端 Chromium 渲染成 1080×1440 的 3:4 PNG（登录即可用，不消耗生成额度；容器镜像内置 Noto CJK 字体）。
- 云端模式统一走 `POST /api/tools/:toolId`，消耗官方模型额度；自定义模型在浏览器端直连，不消耗额度。

## 版本策略

| 版本 | 运行方式 | 面向用户 | 能力边界 |
|---|---|---|---|
| 免费版 | 自部署或云端 | 所有用户 | 基础生成、内容库、发布包、手动复盘、结构库 |
| Pro | 云端订阅 | 个人博主、运营 | 更多额度、批量生成、发布队列、高级复盘 |
| Team | 云端订阅 | 品牌、代运营 | 多账号、团队协作、审核流 |

**免费版是持续维护的主线基础产品，不是残缺 demo**；付费层加的是规模与协作，而不是解锁基础能力。自部署与云端免费版是同一套免费版，不另设「开源版」档位。

**Pro 订阅周期**：月付 ¥99 / 季付 ¥249（省 16%）/ 年付 ¥799（省 33%，折合 ¥66.6/月）。同套餐续费从当前到期日自动顺延，剩余天数不浪费。Team 套餐暂不开放购买（团队功能入口未开放），已开通的用户不受影响。周期与定价统一定义在 `src/domain/billing.ts`。

## 免费 / 付费切分

| 能力 | 免费版 | Pro / Team |
|---|---|---|
| 账号档案 | 1 个 | 多个 |
| AI 生成 | 基础模板 + 本地生成 | 更多额度、高级模板 |
| 内容库 | 有 | 有 |
| 发布包 | 复制发布 | 发布队列、排期 |
| 复盘 | 手动录入 + 基础指标 | 高级复盘建议 |
| 批量生成 | 否 | 是 |
| 团队协作 | 否 | 是（Team） |

## 权益模型（Open Core 的关键）

能力与额度集中登记在 `src/domain/entitlements.ts`：

- `capability`：能力开关，如 `content.batch`、`publish.queue`、`team.workspace`。
- `quota`：额度，如 `content.generate`（每档套餐的生成次数）。

服务端是最终授权边界，前端只负责展示。仓库把通用权益规则放在领域层，并在服务端接口中再次校验，避免只靠前端限制。

## 部署模式

通过环境变量区分运行环境：

```bash
# .env
VITE_DEPLOYMENT_MODE=community   # community 或 cloud
VITE_USER_PROVIDED_AI_KEY=true   # community 本地模式启用
```

`community` 模式：本地确定性生成器，无需 API Key，数据存 localStorage，基础闭环离线可用。
`cloud` 模式：设置 `VITE_API_BASE` 后走服务端账号、额度与订阅；未设置则退化为本地模式。

## 快速开始

要求 Node.js 18+（推荐 20+，服务端用到内置 `node:sqlite`，需 22.5+）。

```bash
npm install
npm run dev          # 前端开发服务器（纯本地模式，免后端）
npm run dev:server   # 后端 API（Node 内置 SQLite，无需额外数据库）
npm run build        # 前端 + 服务端类型检查 + 前端构建 + 后端打包
npm run build:web    # 只构建前端
npm run build:server # 只打包后端（esbuild 单文件 → dist-server/server.js）
npm run start        # 运行已打包的后端（需先 npm run build）
npm run test         # 单元测试（权益 / 指标 / 生成器 / 敏感词 / JSON）
```

构建产物在 `dist/`，可用 `npm run preview` 预览。

热门排行榜默认走**游客态免登录采集**（容器内置 Chromium，访问小红书公开 explore 频道流），部署后启动 1 分钟即自动出数、每 6 小时自动同步，无需任何人工操作。可选升级：在 `/admin`「排行榜采集」扫码后自动切换为登录态搜索采集，指标更全（含收藏/评论/分享）。监测分类对齐小红书公开频道：美妆个护（彩妆）/穿搭/美食/家居生活/职场教育/旅行探店。

### 跑通云端订阅（前端 + 后端）

```bash
# 终端 1：启动后端
npm run server

# 终端 2：启动前端并指向后端
# 创建 .env：VITE_API_BASE=http://localhost:8787/api
npm run dev
```

打开前端会先进入注册/登录页；注册后生成内容走服务端、按套餐扣额度；套餐对比里用演示兑换码开通订阅。

## 部署

构建产出前端 `dist/` 和后端 `dist-server/server.js`。生产为**单应用部署**：后端同时托管前端静态资源、API 和只读排行榜采集任务。

### 方式一：Docker Compose（推荐）

```bash
docker compose up -d --build
```

默认监听 `8787` 端口，SQLite 数据持久化在 `rednote-data` 卷。可通过环境变量注入模型配置：

```bash
OPENAI_BASE_URL=https://api.deepseek.com/v1 \
OPENAI_MODELS=deepseek-chat,deepseek-reasoner \
OPENAI_API_KEY=xxx \
docker compose up -d
```

### 方式二：手动部署

```bash
npm ci
npm run build          # 产出 dist/ 与 dist-server/server.js
REDNOTE_PORT=8787 node dist-server/server.js
```

前端云端模式需要构建时注入 `VITE_API_BASE`（同源可留空，直接用 `/api`）：

### C 端上线（面向真实用户）

单应用部署：后端容器同时托管前端、API 与采集任务，**不需要单独部署前端**。上线步骤：

1. **服务器**：2C4G+，装 Docker；DNS 把域名 A 记录指向服务器（国内服务器需 ICP 备案）。
2. **构建并启动**（cloud 模式开通注册/订阅/升级完整链路）：

   ```bash
   VITE_DEPLOYMENT_MODE=cloud    ADMIN_PASSWORD=<强密码>    OPENAI_BASE_URL=https://api.deepseek.com/v1    OPENAI_MODELS=deepseek-chat    OPENAI_API_KEY=<key>    docker compose up -d --build
   ```

3. **HTTPS 与域名**：参考 `deploy/nginx-rednote.conf.example`，在现有 nginx 容器加 server 块反代 `127.0.0.1:8787`，certbot 签发证书；`/admin` 在 nginx 层做 IP 白名单。
4. **上线检查**：管理密码已改 → 真实支付替换 `checkout/pay` 演示桩 → 排行榜采集扫码 → `https://域名` 注册一个用户走通「生成 → 订阅」全流程。


```bash
VITE_API_BASE=/api npm run build
```

生产环境建议用 systemd / pm2 托管 `node dist-server/server.js`，并在前置 Nginx 做 HTTPS 与域名（国内服务器需完成 ICP 备案）。

手动部署排行榜采集时可设置以下环境变量：

```bash
XHS_BROWSER_PATH=/usr/bin/chromium       # 浏览器可执行文件
XHS_PROFILE_PATH=/data/xhs-profile      # 登录状态持久化目录
XHS_AUTO_SYNC_HOURS=6                    # 自动同步间隔
XHS_ITEMS_PER_CATEGORY=20                # 每个分类的样本上限
```

Docker 镜像已经包含 Chromium 和虚拟显示环境，不需要再运行独立采集服务。

## 服务端与订阅（Open Core 的授权边界）

后端 `server/` 用 Node 内置模块实现，零原生依赖：`node:http` + `node:sqlite` + `node:crypto`（scrypt 密码哈希 + 随机 token）。

**服务端是唯一可信授权来源**：生成额度、套餐能力都在服务端校验，客户端不能绕过。额度用尽返回 `402`，前端据此弹升级。

| 端点 | 作用 |
|---|---|
| `POST /api/auth/register` | 注册（邮箱 + 密码） |
| `POST /api/auth/login` / `logout` | 登录 / 登出 |
| `GET /api/me` | 当前用户套餐、额度、订阅到期 |
| `POST /api/generate/topics` | 服务端授权 + 生成选题 + 扣额度 |
| `POST /api/generate/note` | 服务端授权 + 生成笔记 + 扣额度 |
| `POST /api/generate/batch` | 批量生成 N 篇（Pro 能力） |
| `POST /api/tools/:toolId` | 执行 AI 工作台 11 个工具（鉴权 + 扣额度） |
| `POST /api/render` | 封面/排版方案渲染成 3:4 PNG（鉴权，不扣额度） |
| `POST /api/billing/checkout` | 创建订单（真实环境接支付下单） |
| `POST /api/billing/pay` | 支付回调（真实环境由网关 webhook 调用） |
| `POST /api/billing/subscribe` | 开通订阅（演示兑换码，走订单 + 订阅） |
| `POST /api/admin/login` | 管理后台登录（`ADMIN_PASSWORD`） |
| `GET /api/admin/stats` / `users` | 运营统计 / 用户列表 |
| `POST /api/admin/users/:id/plan` | 修改用户套餐 |
| `POST /api/admin/users/:id/quota` | 重置用户额度 |
| `GET /api/hot-posts` | 查询总榜、日榜、周榜和分类榜 |
| `GET /api/admin/xhs/status` | 检查采集账号登录状态 |
| `POST /api/admin/xhs/login-qr` | 获取管理员扫码二维码 |
| `POST /api/admin/hot-posts/sync` | 立即同步全部监测分类 |

**付费闭环**：下单（checkout）→ 支付回调（pay）→ 生成订阅记录（30 天周期）→ 更新套餐并重置额度；订阅到期自动降级回 free。真实支付需要商户资质，本仓库以「演示兑换码」（`Pro=DEMO-PRO`、`Team=DEMO-TEAM`）走通完整订单 + 订阅流程，返回结果标注 `simulated: true`。接入真实支付时，替换 `checkout`/`pay` 处理函数为 Stripe / 微信支付即可，前端与权限模型不变。

**运营管理后台**：独立入口 `/admin`（与用户端分包构建，用户前端不含后台代码），用 `ADMIN_PASSWORD`（默认 `admin123`，生产必改）登录。提供经营概览、用户管理（改套餐 / 调整额度 / 重置用量 / 邮箱搜索）与排行榜采集管理。后台 token 存内存，服务重启失效；生产环境建议在 nginx 层对 `/admin` 做 IP 白名单（见 `deploy/nginx-rednote.conf.example`）。

**真实热门榜**：管理员扫码一次后，服务端按美妆、穿搭、母婴、家居、职场、旅行六类关键词读取公开搜索页面，保存封面、作者、互动数和原文地址。总榜按当前互动热度排序；日榜和周榜按 SQLite 快照的互动增量排序。该榜单是本站监测样本，不代表小红书官方全站排名。

官方模型走 `OPENAI_BASE_URL` / `OPENAI_MODELS` / `OPENAI_API_KEY` 环境变量（由部署方配置，不信任客户端 Key）。`OPENAI_MODELS` 使用逗号分隔，第一个模型是免费用户的默认模型；未配置时官方生成接口返回明确错误。

## 技术栈与目录

- React 18 + TypeScript + Vite（前端）
- Node 内置模块 + TypeScript（后端，`tsx` 运行）
- Playwright Core + Chrome/Edge/Chromium（只读排行榜采集）
- 纯 CSS 设计系统（无 UI 框架依赖），`lucide-react` 图标
- 前端 localStorage 持久化；后端 SQLite（`node:sqlite`）
- `vitest` 单测

```
src/
├── domain/          # 纯领域逻辑（前后端共享）：类型、权益、生成器、指标、敏感词
│   ├── types.ts
│   ├── entitlements.ts
│   ├── generator.ts     # 确定性本地生成器（免 Key）
│   ├── llm.ts           # 模型配置类型
│   ├── metrics.ts
│   ├── compliance.ts
│   └── xhs/             # AI 工作台 11 个工具的领域引擎与注册表
├── providers/       # 生成 provider 抽象（本地 / OpenAI 兼容，前后端共享）
│   ├── types.ts
│   ├── local.ts
│   ├── openai.ts
│   ├── json.ts
│   └── index.ts
├── api/             # 前端 API client（cloud 模式）
│   └── client.ts
├── store/           # 状态与持久化
│   ├── storage.ts
│   └── store.tsx
├── ui/              # 页面与组件
├── config.ts        # 部署模式与环境配置
├── App.tsx
└── __tests__/
server/
├── index.ts         # HTTP 服务 + 路由 + 服务端 authorize
├── db.ts            # node:sqlite 数据访问
├── auth.ts          # scrypt 密码哈希 + token
├── provider.ts      # 服务端 provider（读部署方环境变量）
├── hotPosts.ts      # 排名、快照和定时同步
├── render.ts        # 封面/排版方案 → 3:4 PNG（Chromium 渲染）
└── xiaohongshu.ts   # 浏览器登录与只读搜索采集
```

## 生成 Provider（本地 / OpenAI 兼容）

生成逻辑通过 provider 抽象，页面与数据结构不感知具体模型：

- **本地生成器**（默认）：根据「赛道 + 目标 + 产品 + 风格」的种子，从模板库确定性生成，无需网络、无需 Key。相同输入产出相同结果（有单测保证）。
- **自定义 OpenAI 兼容接口**：免费用户可在「账号设置 → 自定义模型」填入接口地址与模型名，并在生成页切换使用。支持 Ollama、LM Studio、DeepSeek、OpenAI 等兼容 `/chat/completions` 的端点，自定义生成不消耗平台额度。

选择 OpenAI 兼容接口但配置不完整时会直接提示缺失项，避免误用本地生成器。`src/providers/` 目录是自定义模型的接入层：

```
src/providers/
├── types.ts     # GenerationProvider 接口
├── local.ts     # 确定性本地实现
├── openai.ts    # OpenAI 兼容实现（fetch + JSON 解析）
├── json.ts      # 大模型 JSON 提取（容错 markdown 代码块）
└── index.ts     # getProvider(config) 工厂
```

> 注意：浏览器直连第三方接口存在 CORS 与密钥暴露风险。免费自托管版为方便用户保留了直连能力，**正式云端产品应由服务端代理转发请求**。

## 发布边界（合规）

本产品采用 **半自动发布**，不托管账号、不代发：

- 系统生成发布包，用户复制内容后在 App 内由本人确认发布。
- 发布功能不索取小红书账号密码、不代发内容；排行榜只保存管理员主动扫码建立的独立只读会话。
- 敏感词检查仅为示例词库，非官方完整清单，正式使用前应替换为更完整的合规词库。

## 许可证

代码以 [AGPL-3.0](./LICENSE) 发布。选择 AGPL 是为了：他人若将本代码改造成对外提供的 SaaS，需要同样公开其修改，从而保护 Open Core 商业化的可持续性。

> 注：许可证涉及法律判断，正式发布或融资前建议请专业人士复核。

## Roadmap

- [x] 单仓库骨架 + 权益模型
- [x] 账号档案、选题/笔记生成、内容库、发布包、手动复盘
- [x] 响应式布局（桌面侧边栏 + 移动端底部导航）
- [x] 生成 provider 抽象（本地确定性 + OpenAI 兼容接口）
- [x] 云端账号 / 订阅 / 额度系统（服务端 authorize）
- [x] 订单 + 订阅周期 + 到期自动降级 + 额度重置
- [x] 运营管理后台（用户 / 套餐 / 额度 / 统计）
- [x] 真实热门榜（扫码登录 / 分类采集 / 日榜周榜 / 图片与原文）
- [x] 结构库（6 种爆款结构 + 生成时按结构写）+ 结构热度榜 + 个人复盘榜
- [x] 批量生成（Pro）、高级复盘建议（Pro）
- [x] 发布排期与今天待发（Pro）
- [x] AI 工作台：起号总控 / 定位 / 热点选题 / 标题 / 写作 / 封面 / 排版 / 配图 / 体检 / 复盘（本地引擎 + LLM 双通道）
- [x] PWA：手机「添加到主屏幕」、桌面安装为独立应用；Service Worker 缓存静态资源（/api 与 /admin 不缓存）
- [ ] 真实支付接入（Stripe / 微信支付回调，checkout/pay 已留替换点）
- [ ] 多账号、团队协作与审核流
