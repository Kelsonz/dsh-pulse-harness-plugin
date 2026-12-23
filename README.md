# DeepSeek Pulse · Harness 浮卡

把 DeepSeek 账号的余额、今日用量和峰谷信息做成一张悬浮卡片，常驻在 **DeepSeek Harness** 的 Web 面板上。

数据来自 Harness 已登录的 DeepSeek 账号，**不依赖 Pulse 原生应用**，不需要单独填写 API Key。

> **相关项目**：DeepSeek Pulse 原生 macOS 应用 —— [Kelsonz/deepseek-pulse](https://github.com/Kelsonz/deepseek-pulse)。本插件运行在 Harness Web UI 中，两者独立维护、可独立使用。

> 这是一个非官方社区插件，与 DeepSeek 官方无关。DeepSeek 名称和鲸鱼标志归 DeepSeek 所有。

[功能](#功能) · [安装](#安装) · [使用](#使用) · [隐私与安全](#隐私与安全) · [工作原理](#工作原理) · [开发](#开发) · [常见问题](#常见问题)

---

## 最近更新

**v0.5.11 — 更新提示不再乱跳**

- 发现新版本后点击提示，不再跳 GitHub 仓库首页，而是直接打开对应版本的 Release notes，先看更新内容。
- 本地 link 开发版没法由插件自己更新，想升级请 `git pull`；其它安装方式请走 DSH 插件管理器 / dshmarket 的更新入口。

**v0.5.10 — 活跃会话最多显示 5 个**

- 「今日活跃会话」变成可滚动区域：只显示 5 行，超出后在列表内部滚动；标题旁显示会话总数。
- 列表可聚焦键盘滚动，滚轮滚动不会触发卡片拖拽；重新生成展开态与热力图截图。

**v0.5.9 — 金额和 token 紧挨着**

- 「总计 / 日均」行把金额与 token 合成一个值组；总金额更长时，日均那一层也不会在金额和 token 之间出现大空档。
- 总计 / 日均仍共用标签列，切换时起点对齐。

**v0.5.8 — 热力图指标行收紧**

- 「总计 / 日均」不再用固定列宽撑出大空档，改成共享列宽的自动布局；切换时金额与 token 仍然对齐。

**v0.5.7 — 回到紧凑的进度条风格**

- 「今日活跃会话」去掉卡片边框、底色和内边距，恢复旧版那种紧凑的标题 + 右侧 token + 细渐变条排版。
- 仍然按 session 拉平列出、按 token 降序，不按工作区分组。

**v0.5.6 — 今日活跃会话直接列出来**

- 不再按工作区聚合展示，改成把所有今天有 token 用量的 session 拉平成卡片列表，按 token 从高到低排序。
- 每张卡片显示 session 标题、token 和比例条；不再显示工作区名称。

**v0.5.5 — 显示今日活跃的 session**

- 每个工作区只显示当天最后活跃的 1 个 session，并在标题旁标注「今日活跃」。
- 候选 session 的 `lastActiveAt` 只取当天事件时间，不再使用跨日时间。

**v0.5.4 — 每个工作区只看最近活跃的 session**

- 「今日工作区」每个工作区只排当天最近活跃的 1 个 session，显示它的标题与 token；不再列出全部会话。
- 工作区总量仍统计全部 session，条内仍按 session 分段，悬停色块可看对应详情。

**v0.5.3 — 工作区卡片 + 一批稳定性修复**

- 「今日工作区」每个工作区一张卡片：条内按 session 分段，点击卡片（或键盘 Enter / Space）展开 session 图例，标题、token 一眼可见；悬停色块仍可看详情。
- 工作区统计修复子会话归属、跨午夜与超过 60 个会话的漏算；切账号、历史重试、跨日刷新等一批稳定性问题一并修复。
- 修复并发刷新、卡片变高越界、错误文案、数字边界与英文单位残留；热力图支持键盘操作。
- 路由改用 DSH WebServer 正式鉴权，不再依赖已移除的 `connection.requestRejection`。

**v0.5.2 — Windows 标题栏边界修复**

- 修复 Windows Desktop 下卡片被拖进窗口标题栏区域的问题：现在能正确解析 DSH 的 `calc(...)` 顶边距。

**v0.5.1 — 周末也有小圆点**

- 热力图周六 / 周日日期下方多了一个细微小点，终于不会把周末当工作日。
- README 截图全部换成虚构数据；工作区名称统一成「示例工作区 A/B/C」，不碰真实信息。

**v0.5.0 — 工作区 token 账单开张**

- 展开卡片新增「今日工作区」：哪个工作区烧的 token 多，条子就长一点。
- 不显示合计，免得和顶部平台口径打架；只把各工作区的账摆出来。
- 数据来自本机 DSH 会话日志，缓存 60 秒，手动刷新也会一起更新。

**v0.4.4 — 卡片学会自己查更新了**

- 展开卡片最下面会偷看 GitHub：有新版本就冒个泡，点一下直接去仓库。
- 刷新图标结束扭秧歌，换成正经圆形箭头。
- 时间不再秒报数：刚刷新就是「刚刚」，不会再出现「5 秒前」这种社交尴尬。
- 顺手扶正了展开态偶尔因数据抢跑而躺平的小 bug。

## 功能

### 缩略态（默认）

- **今日消耗（主）**：第一行显示绿色金额大字，Token 在同一行右侧；金额超过 1,000 时同样使用 `K / M / B` 缩写。
- **峰谷状态 / 可用余额（次）**：第二行左侧显示峰谷徽标与剩余时间，右侧显示可用余额，两处字号一致；余额大额自动用 `K / M / B` 缩写，保留 4 位有效数字（小数最多 2 位，例如 `¥12.80K`、`¥128.0K`、`¥1.28M`），悬停可看精确金额。
- **Token 样式**：数值加粗、使用主文字色，单位 `tok` 缩小一级。
  - `> 1 天`：`2d 15h`
  - `> 1 小时`：`15h`
  - `< 1 小时`：`42min`
  - `< 1 分钟`：`35s`
- 余额增加时播放一枚金币翻转上升 + 余额金色发光的小特效（约 2 秒；首次加载不触发）。
- 双击卡片展开 / 收起；拖动移动位置；位置和折叠状态保存在浏览器。

### 展开态

- 精确倒计时：`距谷价 02:13:45` / `距峰价 01:02:03`。
- **按模型分线的柔线趋势图**：横轴固定为当天 `00–24`，共用对数纵轴，每个模型一条同色柔线；底部是总量点状填充，横轴上方约 `3px` 的低带表示峰 / 谷区间；右侧显示谷价时段 Token 占比。
- **今日峰时 / 谷时拆分**：成本、`tok` 用量、有用量时长（只统计有 Token 消耗的小时桶），以及峰 / 谷占比条。
- **今日活跃会话**：不按工作区分组，直接列出今天有 token 用量的所有 session，按 token 从高到低排序；每行显示标题、token 和细比例条（沿用旧版紧凑风格）。列表最多显示 5 行，超出后可在区域内滚动；标题旁显示 session 总数。来自本机会话日志，包含 DSH 中所有模型。
- **近 14 天热力图**：14 个日格，格内 `B / M / K` 表示当日 Token 单位；颜色按峰 / 谷 Token 占比渐变，深浅表示用量；周末日期下方有细微小点；热力图上方不占标题，整行轮换显示总计 / 日均（成本与 Token），5 秒淡入淡出，点击可手动切换；悬停查看当天明细。
- 相对更新时间（刚刚 / 分钟 / 小时 / 天）与官方用量页入口（鲸鱼按钮）。
- **可更新提示**：检测到 GitHub 仓库有更高版本时，展开态最下方淡入一条提示，点击打开对应版本的 Release notes 查看更新内容。

### 峰谷规则

- 按北京时间（`Asia/Shanghai`）计算：周一至周五 `09:00–12:00`、`14:00–18:00` 为峰价，其余时间为谷价。
- 周末和法定节假日按谷价处理；插件内置 2026–2027 年节假日表。
- 表外的年份需要更新 [client.js](./client.js) 中的 `HOLIDAYS`。

---

## 截图

截图使用演示数据，不包含真实余额或用量。

| 缩略态 | 展开态 |
| --- | --- |
| <img src="assets/screenshot-compact.png" width="240" alt="缩略态"> | <img src="assets/screenshot-expanded.png" width="240" alt="展开态"> |

近 14 天热力图（`B / M / K` 单位）：

<img src="assets/screenshot-heatmap.png" width="420" alt="近 14 天 B/M/K 热力图">

## 语言

跟随 DSH 的语言设置，插件 UI 与详情文案提供 8 种语言：

- 中文（zh）
- English（en）
- 日本語（ja）
- Español（es）
- Français（fr）
- Deutsch（de）
- Русский（ru）
- Português（pt）

DSH 的其余内置语言通过 en 回退。

---

## 环境要求

- **DeepSeek Harness** Desktop 或 Web，`>=0.2.2-rc.5`。
- DSH 已登录 DeepSeek 账号，并且能访问 `platform.deepseek.com`。
- **不需要** Pulse 原生应用，也不需要 `npm install`；插件是纯 JavaScript，无原生依赖。

### 平台兼容性

| 平台 | 验证环境 | 状态 |
| --- | --- | --- |
| macOS Desktop | DSH `0.2.2-rc.5` | 已验证（开发基线） |
| Windows 10 x64 Desktop | DSH `0.3.0-rc.4` | 已验证：浮卡正常显示，余额 / 今日用量、趋势图、峰谷拆分、工作区用量、14 天热力图与更新时间均正常加载；`v0.5.2` 修复标题栏拖拽边界 |
| Linux | — | 未验证 |
| DSH Web（浏览器） | — | 未单独验证 |

---

## 安装

1. 克隆仓库：

   ```sh
   git clone https://github.com/Kelsonz/dsh-pulse-harness-plugin.git
   ```

2. 打开 DeepSeek Harness → 左下角 **设置** → **插件** → **添加插件（本地目录）**。
3. 选择克隆下来的仓库根目录（包含 `package.json` 的那一层）。
4. 在插件列表中启用 **DeepSeek Pulse**。
5. 刷新 Harness 页面（macOS `⌘R`，其他平台 `F5`）。

浮卡默认出现在窗口右上角。

> 这是一个 DSH 本地 bundle，不通过 npm 分发；`package.json` 中的 `@local/dsh-pulse` 名称仅供本地安装使用。`private: true` 用于防止误发布到 npm。

### 升级

```sh
git pull
```

然后在 DSH 插件页停用再启用 **DeepSeek Pulse**，并刷新页面。`package.json` 版本变化后建议重载一次 Host 半边。

### 卸载

插件页停用或移除 **DeepSeek Pulse** 即可移除浮卡，不影响 DSH 登录状态。

---

## 使用

- **双击卡片**：缩略 / 展开切换；卡片聚焦时也可按 `Enter` / `Space`。
- **拖动卡片**：按住拖动，位置自动保存；窗口缩放或换显示器后会自动回到可见区域。
- **鲸鱼按钮**：打开 DeepSeek 平台用量页。
- 数据每 `120 秒`刷新一次；展开态底部右侧有手动刷新按钮，点击会强制跳过 Host 缓存，立即刷新余额 / 今日用量 / 近 14 天历史 / 会话用量（刷新时图标旋转）。失败时保留上次成功数据，并在展开态底部显示错误和上次数据时间。
- 近 14 天热力图只在展开时请求，Host 侧缓存 `10 分钟`；会话用量 Host 侧缓存 `60 秒`。

---

## 隐私与安全

- **令牌只存在 Host 进程内存**：Host 半边通过 `ctx.deepseekAccount.getPlatformSession()` 取得 DSH 已登录账号的平台授权，仅用于向 `platform.deepseek.com` 发起账单请求；不落盘、不进入页面、不发送到其他地址。
- **浏览器只收到聚合数字**：余额、Token、成本、工作区与会话显示名、按会话拆分的 token 在 Host 聚合后再返回页面，页面拿不到令牌。
- **DSH 登录鉴权**：四个只读路由都以 `auth: 'required'` 注册，由 DSH WebServer 校验 Host / Origin 和浏览器会话；未通过时返回 `401` / `403`，非只读方法返回 `405`。是否允许其他受信 Host 访问由 DSH 自身的 WebServer 配置决定。
- **数据范围**：显示的是当前 DSH 登录的 DeepSeek 账号的平台账单，包含该账号下所有 API Key 的用量，不只是 DSH 自身。
- **平台口径 / 会话口径**：余额、今日平台消耗、趋势图、热力图只统计 DeepSeek 平台；会话用量来自本机 DSH 会话日志，因此包含 DSH 中所有模型（含 MiniMax 等第三方 provider），可能和顶部平台数字对不上。
- **不依赖 Pulse 原生应用**：不读取 Pulse 的文件，不调用 Pulse 进程。
- **版本检查**：插件加载后会读取 GitHub 上 `package.json` 的版本号，Host 侧成功缓存 6 小时；请求只包含常规 HTTP 头，不包含账号、余额或用量数据，失败时静默。
- **无遥测**：插件不会向第三方上报行为或使用数据。

### 上游接口

| 接口 | 用途 |
| --- | --- |
| `/api/v0/users/get_user_summary` | 余额 |
| `/api/v0/usage/by_api_key/amount` | 今日 / 按模型 / 按小时的 Token |
| `/api/v0/usage/by_api_key/cost` | 今日 / 按天的成本 |

> 这些是 `platform.deepseek.com` 的 Web 接口，不是公开 API，可能随平台更新而变化。

---

## 工作原理

```text
dsh-pulse-harness-plugin/
├── package.json         # DSH bundle 清单（dsh.bundle / dsh.client）
├── cordis.patch.yml     # 向 profile 插入 deepseek-pulse 行
├── index.js             # Host 半边：只读路由 + 平台请求 + 缓存
├── workspace-usage.js   # 会话 → 工作区归属（含子会话的父级链）
├── client.js            # Web 半边：shell.overlay 浮卡
├── locale/              # 插件详情文案（8 种语言）
│   ├── zh.json  en.json  ja.json  es.json
│   ├── fr.json  de.json  ru.json  pt.json
├── icon.svg             # DSH 插件图标（透明背景，由 Plugin Manager 画外框）
├── assets/icon-180.png  # 插件市场用的 180×180 位图图标
├── assets/screenshot-*.png # README / 市场截图（演示数据）
├── screenshots.json     # awesome / dsh-market 截图列表
├── .github/workflows/   # CI：node --check + 本地校验
├── scripts/check.mjs    # 校验 manifest / locale key / 仓库文件
├── scripts/check-workspaces.mjs # 工作区归属回归测试
├── scripts/check-host.mjs # Host 缓存 / 账号切换回归测试
├── scripts/check-client.mjs # 客户端数字与时间格式回归测试
├── SECURITY.md          # 安全披露说明
├── README.md
├── CHANGELOG.md
├── LICENSE
└── .gitignore
```

### 数据流

```text
DeepSeek 账号
   │  DSH getPlatformSession()
   ▼
Host (index.js)
   ├── GET /dsh-pulse/state       → 余额 / 今日 / 按小时 / 按模型
   ├── GET /dsh-pulse/history     → 近 14 天逐日 Token 与成本
   ├── GET /dsh-pulse/workspaces  → 当日各 session token
   └── GET /dsh-pulse/update      → 当前版本 / GitHub 最新版本
   │  需 DSH 登录会话，只读，JSON
   ▼
Client (client.js)
   └── shell.overlay 浮卡
```

- Host 侧对今日快照缓存 `60s`（失败 `10s`），对 14 天历史缓存 `10 分钟`，对会话用量缓存 `60s`。
- 历史数据由 14 个逐日 `amount` 请求 + 1 个区间 `cost` 请求组成，并发执行。
- 所有本地路由都不返回令牌，响应带 `cache-control: no-store`。

---

## 开发

无需构建步骤：

```sh
node --check index.js
node --check client.js
```

或：

```sh
npm run check
```

- 修改 `client.js` 后刷新 Harness 页面即可（客户端加载器会重新读取模块）。
- 修改 `index.js` 后需要在 DSH 插件页停用 / 启用插件，或重启 Harness，让 Host 半边重新加载。
- 常用常量：`CARD_WIDTH`（264px）、`REFRESH_MS`（120s）、`HISTORY_DAYS`（14）、`HOLIDAYS`（2026–2027）。
- 本地自测接口：

  ```sh
  curl -s http://127.0.0.1:<DSH_PORT>/dsh-pulse/state
  curl -s http://127.0.0.1:<DSH_PORT>/dsh-pulse/history
  ```

  端口以当前 Harness 实例为准。

### 发布文案

- **插件卡 / 市场列表描述**：保持稳定的功能简介。插件包内是 `locale/<lang>.json` 的 `meta.description`；awesome / dshmarket 列表在 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 的条目 YAML 里，只有改这条稳定描述时才需要 PR 那个仓库。
- **最新版本做了什么**：写在本 README 顶部「最近更新」和 GitHub Release notes 里。dshmarket 会抓取 README 快照，并把「What changed」链到 release notes / commits；发版不需要为了更新亮点去改市场条目，也不建议把版本号写进市场卡描述。

---

## 已知限制

- Linux 与 DSH Web（浏览器）尚未验证；macOS Desktop `0.2.2-rc.5` 与 Windows 10 x64 Desktop `0.3.0-rc.4` 已验证。
- 近 14 天历史中某一天请求失败时，该天会标记为失败并从日均中排除；约 1 分钟后自动重试，也可手动刷新。
- 上游是平台 Web 接口，不是公开 API，接口变更可能导致插件失效。
- 节假日表只覆盖 2026–2027；跨年后需要更新。
- 数据是账号级汇总，无法区分 DSH 与其他客户端的用量。
- 只统计 DeepSeek 平台账号的用量；MiniMax 等第三方模型不经过该账单，不会显示（今日无 DeepSeek 用量时展开态会给出说明）。
- 展开态的热力图请求频率受平台限流影响；如遇限流，稍后刷新即可。
- 插件没有设置界面；卡片宽度、刷新间隔、节假日表等通过代码常量调整。

---

## 常见问题

**看不到浮卡？**

1. 确认插件已启用；
2. 刷新 Harness 页面；
3. 确认 DSH 版本为 `>=0.2.2-rc.5`；
4. 打开开发者工具查看是否有客户端加载错误。

**显示「未登录 DeepSeek 账号 / 登录已过期」？**

在 DSH 账号设置中重新登录 DeepSeek 账号，然后刷新页面。

**显示「Pulse 服务未就绪」？**

在插件页停用再启用 **DeepSeek Pulse**，让 Host 半边重新加载；仍不行则重启 Harness。

**峰谷时间不对？**

峰谷固定按北京时间计算，与系统时区无关。先检查日期是否在 2026–2027 内置节假日表范围内；跨年或调休变化需要更新 `HOLIDAYS`。

**显示「无法访问 Pulse 数据」？**

请刷新页面并确认仍处于已登录的 DSH 会话中；DSH WebServer 鉴权未通过时会拒绝这四个路由。

**余额为什么显示成 `K / M / B`？**

余额达到 1,000 后自动缩写，避免挤占峰谷徽标；鼠标悬停余额可看完整金额。

**我用 MiniMax / 其他第三方模型，插件会显示它们的用量吗？**

不会。插件只读 DeepSeek 平台账号的账单，第三方 provider 的调用不经过这个账单；卡片的余额和 DeepSeek 账号用量仍正常显示。如果今天没有 DeepSeek 用量，展开态会出现「今日暂无 DeepSeek 平台用量」的提示。

---

## English quick start

A floating DeepSeek Pulse card for the **DeepSeek Harness** Web panel: wallet balance, today's spend and tokens, peak/off-peak countdown, per-model token trend, peak/off-peak split, and a 14-day heatmap.

> **Companion app**: [DeepSeek Pulse for macOS](https://github.com/Kelsonz/deepseek-pulse) — the native desktop widget. This plugin runs in the Harness Web UI and does not require the app.

- Requires DeepSeek Harness `>=0.2.2-rc.5` (as declared in `engines.dsh`) with a signed-in DeepSeek account and access to `platform.deepseek.com`.
- No Pulse desktop app, native code, or npm dependencies.
- Install: clone the repo, then **DSH → Settings → Plugins → Add plugin (local directory)**, select the repo root (the folder containing `package.json`), enable **DeepSeek Pulse**, and refresh the page.
- Data is read by the Host half through `getPlatformSession()` and stays local; the login token never reaches the page. The local routes are read-only `GET`s gated by DSH WebServer's required authentication.
- Verified on macOS Desktop `0.2.2-rc.5` and Windows 10 x64 Desktop `0.3.0-rc.4`; Linux and the browser-based DSH Web UI are untested.
- Windows Desktop `v0.5.2` fixes title-bar drag clamping by resolving the `calc(...)` value of `--dsh-frame-overlay-top` to pixels.

---

## License

[MIT](./LICENSE)

DeepSeek and the whale mark are trademarks of DeepSeek. This project is unofficial and is not affiliated with or endorsed by DeepSeek. The whale path used by the usage-page button is taken from Harness UI primitives and is used only as an entry point to the official usage page.
