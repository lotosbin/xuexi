# 学英语 · 词根词缀

面向中学生的英语词根词缀学习工具，纯静态页面，无需联网、无需登录。

## 在线使用

- **互动课**（推荐）：https://lotosbin.github.io/xuexi/
- 打印练习卷 · 辐射图版：https://lotosbin.github.io/xuexi/worksheet-radial.html
- 打印练习卷 · 基础版：https://lotosbin.github.io/xuexi/worksheet-basic.html

## 互动课功能

| 模块 | 说明 |
|---|---|
| 课程地图 | 45 个词根 / 前缀 / 后缀家族，按年级过滤，显示掌握进度 |
| 辐射图 | 点中心词根，四周展开同族单词；点单词看拆解、听发音 |
| 拼单词 | 把打乱的零件点进卡槽拼出单词，拼对加 XP |
| 闪卡 | 翻面看拆解与释义，认识 / 不认识 |
| 小测验 | 三种题型混考，错题自动收进错题本 |
| 错题本 | 只看错题重考，答对即移除 |
| 配套教材 | 按当前年级直链到免费教材 PDF（见下） |

另有 **[分屏对战](battle.html)**：上方角色对战区（血量 / 护盾 / 连击），下方左右两个玩家各做各的题。
做对随机加护盾或发起攻击，做错随机掉盾或受伤，连续攻击伤害递增。
两台设备输入同一房间号即可配对（基于公共 MQTT broker，支持跨设备 / 跨网络）。

自动化测试：`node tests/e2e-battle.js https://lotosbin.github.io/xuexi/battle.html`
（需 playwright，测试用两个隔离 BrowserContext 模拟两台设备，覆盖战斗规则、配对、题目/答题/状态同步、多回合推进。）


支持 **1-9 年级**切换，词汇量按年级递增（G1 约 13 词 → G9 约 259 词）。学习进度保存在浏览器 localStorage，刷新不丢。

## 学习机制（帮助真正记住）

| 机制 | 实现 |
|---|---|
| 间隔复习 | 答对后熟练度 +1，复习间隔按 1→2→4→7→15→30 天拉长；到期的词出现在首页「今日学习」 |
| 错题重练 | 答错立刻从「已掌握」移除、熟练度归零、下次复习时间设为当前；错题模式只练错题 |
| 即时讲解 | 每题答完立即显示构词拆解（如 `unfair = un- + fair → 不公平的`）和下次复习日期 |
| 自适应出题 | 按「累计答错次数 × 10 + (6-熟练度) × 4 + 到期加权 20」排序，薄弱词优先进入测验 |
| 错误次数累计 | 即使后来答对，err 计数保留，薄弱判断不会被短期正确掩盖 |

学习数据存在浏览器 localStorage，刷新不丢。

自动化测试：
```bash
node tests/e2e-learning.js https://lotosbin.github.io/xuexi/index.html
node tests/e2e-battle.js  https://lotosbin.github.io/xuexi/battle.html
```

## 配套教材来源

站内「📚 配套教材」板块链接到开源项目 **[TapXWorld/ChinaTextbook](https://github.com/TapXWorld/ChinaTextbook)**（⭐ 8.5 万+），该项目收录小学到大学各版本教材 PDF，免费、无水印。

- 小学英语目录：<https://github.com/TapXWorld/ChinaTextbook/tree/master/小学/英语>
- 初中英语目录：<https://github.com/TapXWorld/ChinaTextbook/tree/master/初中/英语>

本站**不存储、不转载**任何教材文件，仅提供索引链接；教材内容版权归原出版单位所有。部分 PDF 因超过 GitHub 单文件限制被拆为 `.pdf.1 / .pdf.2`，合并方法见该仓库 README。

## 本地运行

下载 `index.html`，双击用浏览器打开即可，无需服务器。

## 打印

`worksheet-radial.html` 和 `worksheet-basic.html` 为 A4 打印排版，浏览器打印时选择「实际大小 / 100%」，关闭「适应页面」。

## 说明

单词拆解基于常见词根词缀构词法，个别词的词源演变较复杂（如 `video` 的 `-eo`），页面上标注的是教学用的简化拆解，便于记忆而非严格词源考证。
