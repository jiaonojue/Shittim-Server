# Shittim-Server（简体中文汉化）

[English README](README.en.md) · [上游仓库 Neoexm/Shittim-Server](https://github.com/Neoexm/Shittim-Server)

这是 [Neoexm/Shittim-Server](https://github.com/Neoexm/Shittim-Server) 的个人 fork，在原版基础上为 **Shittim Control Center**（管理面板 / 启动器）添加了**简体中文界面**，并修复了「综合战术考试」无法进入战斗的服务端时间错误。

Shittim-Server 是《蔚蓝档案》（Blue Archive）Steam 版的私人服务器：进度保存在本地 SQLite 数据库里，可以登录、抽卡、推图、装饰咖啡厅，并通过 Control Center 管理账号、背包、邮件、卡池、活动等。

## 本 fork 做了什么

- **Control Center 界面简体中文化**（`zh-cn` 分支）
  - 左侧导航、页面标题与副标题、按钮、表头、表单字段、确认弹窗、提示消息
  - 总览页的环境检查项与诊断信息（`.NET SDK`、服务端程序、游戏数据库、mitmproxy、CA 证书、网关密钥、重定向脚本）
  - 右下角状态栏（启动 / 停止 / 运行中 / 离线 等）与底部控制台标签
  - 全部管理页面：总览、账号、背包、邮件、活动、突袭、总力战、抽卡、通知、模组、配置、更新
  - 货币中文显示名（金币、青辉石、行动点 AP、竞技场票、总力战票、精通币 等）
- 动态游戏数据名称汉化（道具、角色、装备、活动、货币、Boss 代号、通知枚举、维护文案等）：从官方加密 `ExcelDB.db` 提取繁中译名并转简体，在管理面板 API 层显示中文，支持中文搜索
- **修复「综合战术考试 / 联合火力演习」点「入場」无反应**：`TimeAttackDungeonManager.GetTADTimeTicks()` 原返回赛季开始时间，导致房间 `CreateDate` 与 `ServerTimeTicks` 停在赛季开始日，超过 `RoomLifeTimeInSeconds`（3600 秒）有效期而被客户端判为超时；改为返回当前服务器时间。详见 [综合战术考试修复说明.md](综合战术考试修复说明.md)
- 服务端（Shittim-Server）本身输出的运行日志仍为英文，属于正常现象

## 分支

| 分支 | 内容 |
| --- | --- |
| `main` | 上游代码 + 本中文说明 + 综合战术考试时间修复 |
| `zh-cn` | 汉化改动（基于上游 v2026.12.26，含上述服务端修复） |

## 如何使用汉化版

### 方式一：替换已安装的 Control Center（推荐）

1. 先按原版流程安装好 **Shittim Control Center**（见下方「安装」）。
2. 关闭 Control Center。打开它的安装目录下的 `resources` 文件夹，默认位置：
   `%LOCALAPPDATA%\Programs\Shittim Control Center\resources`
3. 把其中的 `app.asar` 改名为 `app.asar.orig` 作为备份。
   （Electron 在没有 `app.asar` 时会改为加载同级的 `app` 目录，汉化版就放在那里。）
4. 把本仓库 `zh-cn` 分支的 `ShittimControlCenter` 整个文件夹复制到 `resources` 下，并重命名为 `app`。
5. 重新打开 Control Center，界面即为简体中文。

> 说明：这种方式下 Control Center 的「应用自动更新」不可用（未包含 `node_modules`），
> 这正好可以避免更新把汉化覆盖回英文。若以后要升级 Control Center，删掉 `resources\app`
> 并把 `app.asar.orig` 改回 `app.asar` 即可恢复原版。

### 方式二：从源码运行

需要已安装 Node.js。

```bash
git clone -b zh-cn https://github.com/jiaonojue/Shittim-Server.git
cd Shittim-Server/ShittimControlCenter
npm install
npm start
```

## 安装（原版流程）

从 [上游 Releases](https://github.com/Neoexm/Shittim-Server/releases) 下载 **Shittim Control Center**（有安装版和便携版）。它会负责整套流程：下载服务端、在缺失时安装 .NET 10 SDK 与 mitmproxy、信任代理的 CA 证书。

就绪卡片显示全部正常后，点击启动服务器的按钮，等待服务端启动完成，然后从 Steam 启动 Blue Archive 即可。Control Center 同时就是管理面板，账号、背包、邮件、抽卡、活动等所有功能都在里面。

## 原版功能

- 不接触官方服务器即可游玩
- 按真实概率或自定义概率抽卡，也可在 Control Center 里配置任意卡池
- 重温 Koyuki 事件、查看隐藏的游戏公告
- 重玩任意旧活动与小游戏
- 推主线关卡：普通、困难、额外、扫荡，以及带敌方回合的策略图
- 装饰咖啡厅、保存与加载预设、邀请轮换访客
- 领取每日/每周任务、成就与签到奖励
- 制造、开箱、自选券，商店消费（AP、神名文字、秘石 等）
- 按自己的节奏阅读剧情，或一键解锁全部剧情
- 通过管理面板给自己发放任意学生、道具或货币，并发送邮件
- 一份安装可运行任意多个账号

## 致谢

- 原项目作者 [Neoexm](https://github.com/Neoexm) 及[上游贡献者](https://github.com/Neoexm/Shittim-Server#credits)
- 本 fork 添加简体中文界面与游戏数据汉化，以及「综合战术考试」服务端时间修复

## 许可

[AGPL-3.0](LICENSE)。本许可仅覆盖服务器代码；Blue Archive 及其资源、数据归其所有者所有。

## 免责声明

仅供学习与研究使用，与 Nexon 无关。
