# 壮美岭南 · 南方风物图鉴

> 一张地图，看遍南方山海。
> 广西 14 个地级市全覆盖 · 联动粤湘黔滇琼闽赣鄂渝川与港澳的交互式文旅图鉴

[**在线体验**](https://lingnan-atlas.pages.dev/) · [**30 秒介绍视频**](media/lingnan-atlas-30s.mp4) · [**视频封面**](media/cover.jpg)

![壮美岭南首页](docs/screenshots/01-home.jpg)

---

## 这是什么

「壮美岭南」是一个**纯静态、无框架、零外部依赖**的中文文旅图鉴网站。
以广西为主场，把广东、湖南、贵州、云南、海南、福建、江西、湖北、重庆、四川与香港、澳门串联成一张可点击的 SVG 地图：

| 数据 | 数量 |
|---|---|
| 省区市 | 13 |
| 目的地 | **49** |
| 主题路线 | 7 条 |
| 风物（民俗 / 美食 / 物产） | 6 / 6 / 4 |
| 广西地级市覆盖 | **14 / 14 全覆盖** |
| 真实授权照片 | 57 张（Wikimedia Commons，CC） |
| 整站体积 | 约 16 MB（可离线浏览） |

---

## 亮点

- **广西 14 市，市市有景**：南宁、柳州、桂林、梧州、北海、防城港、钦州、贵港、玉林、百色、贺州、河池、来宾、崇左，每个地级市都有代表景点；「广西 14 市 · 市市有景」速查条点城市直接展开详情。
- **一张能点、能筛、能规划的地图**：13 省区 SVG 地图、49 个目的地光点、主题标签筛选、7 条跨省主题路线（带流光连线与编号站点）、缩放 / 平移、路线一键收进行程。
- **五重风物**：3D 拖拽卡片轮播、按省筛选的风景图鉴、民俗非遗、带味觉坐标与「今晚吃什么」抽签的舌尖岭南、12 个月应季物产条。
- **智能玩法**：`⌘K` 全站搜索、「AI 小导游」离线规则问答（内置提示词注入护栏、越界话题拦截与未收录地区兜底）、五题「你是哪种岭南人」小测并生成 1080×1440 分享海报、行程海报下载。
- **视觉与体验**：夜航墨绿 + 流金 + 宋韵；开场 preloader、Hero 视差与金尘粒子、卡片 spotlight / 轻 3D 倾斜、顶部滚动进度、路线流光、光点涟漪、音乐均衡器；支持 `prefers-reduced-motion`、键盘操作、focus trap、语义化标签与移动端适配。
- **内容数据驱动**：所有景点、路线、风物、题目都在 [`site/js/data.js`](site/js/data.js)；新增一个目的地 = 一张图 + 一条 JSON。

| 交互地图 · 主题路线 | 广西 14 市全覆盖 |
|---|---|
| ![地图与路线](docs/screenshots/02-map-route.jpg) | ![广西14市](docs/screenshots/03-guangxi-14-cities.jpg) |
| **特色风景 · 山海之间** | **AI 小导游 · 防注入护栏** |
| ![特色风景](docs/screenshots/04-scenic.jpg) | ![AI 小导游](docs/screenshots/05-ai-guide.jpg) |
| **你是哪种岭南人 · 五题小测** | **30 秒朋友圈介绍视频** |
| ![五题小测](docs/screenshots/06-quiz.jpg) | ![30秒视频](media/cover.jpg) |

---

## 广西 14 个地级市 · 代表景点

| 城市 | 代表景点 | 城市 | 代表景点 |
|---|---|---|---|
| 南宁 | 南宁青秀山 | 柳州 | 程阳八寨·风雨桥 |
| 桂林 | 桂林漓江、阳朔遇龙河、龙脊梯田 | 梧州 | 梧州骑楼城 |
| 北海 | 北海银滩、涠洲岛 | 防城港 | 东兴·山海相连地标广场 |
| 钦州 | 钦州坭兴陶·千年古窑 | 贵港 | 桂平西山 |
| 玉林 | 容县真武阁 | 百色 | 百色起义纪念园 |
| 贺州 | 黄姚古镇 | 河池 | 巴马赐福湖 |
| 来宾 | 金秀瑶寨 | 崇左 | 德天瀑布 |

---

## 技术栈

- **纯静态**：HTML + CSS + 原生 JavaScript，无构建步骤、无框架、无外部 CDN / 字体 / 图片请求
- **地图**：阿里云 DataV GeoAtlas 省界 GeoJSON → 预投影为 SVG path（`site/js/geo.js`），`LN_GEO.project(lng, lat)` 统一打点
- **交互**：SVG 路线曲线与流光、IntersectionObserver 揭示、requestAnimationFrame 节流、Pointer Events 拖拽 / 倾斜 / 视差、Canvas 海报导出、SpeechSynthesis 语音导览、localStorage 行程与账号
- **AI 小导游**：离线规则检索 + 安全护栏（输入归一化、leet / 零宽字符 / URL / Base64 解码复查，中英注入模式拦截、话题围栏、未收录地区兜底）
- **部署**：Cloudflare Pages（`https://lingnan-atlas.pages.dev/`），另有 Workers 静态资源版本
- **图片**：57 张 Wikimedia Commons 授权照片，逐张裁切转 WebP；署名见 [`site/CREDITS.md`](site/CREDITS.md) 与站内「图片来源与致谢」

### 30 秒介绍视频

[`media/lingnan-atlas-30s.mp4`](media/lingnan-atlas-30s.mp4)（1080×1920 · 30fps · 30.00s · H.264 + AAC）

- 画面：Computer Use 实际操作线上站点的真实截屏（首页 / 路线地图 / 广西 14 市 / 风物 / 搜索 / AI 小导游 / 小测）
- 配音：千问 `qwen-audio-3.0-tts-plus`（音色 `longanhuan_v3.6`）
- 配乐：《山海入梦》，HappyShrimp 2.0 生成的原创国风纯音乐
- 已烧录中文字幕与 AI 配音 / 配乐标识，可直接发朋友圈

---

## 本地运行

无需安装任何依赖：

```bash
git clone https://github.com/Ivan666jjj/lingnan-atlas.git
cd lingnan-atlas
python3 -m http.server 8080 --directory site
# 打开 http://localhost:8080
```

也可以直接在浏览器打开 `site/index.html`（`file://` 下亦可运行）。

## 部署到 Cloudflare Pages

```bash
npx wrangler pages deploy site --project-name=lingnan-atlas --branch=main
```

## 目录结构

```
site/
  index.html            单页结构（Hero / 探索 / 地图 / 风景 / 民俗 / 美食 / 物产 / 测试）
  css/style.css         设计系统与全部响应式样式
  js/data.js            13 省区 · 49 目的地 · 7 条路线 · 风物 · 题库（数据都在这里）
  js/geo.js             DataV 省界预投影 SVG 路径 + 经纬度投影函数
  js/app.js             搜索、地图、路线、抽屉、行程、测试、AI 小导游与护栏
  js/fx.js              视觉特效层（preloader / 视差 / 粒子 / 倾斜 / 流光 / 进度条）
  assets/img/*.webp     57 张 Wikimedia Commons 授权图片
  assets/audio/bgm.mp3  原创配乐《山海入梦》
  CREDITS.md            图片授权与署名
media/                  30 秒介绍视频与封面
docs/screenshots/       README 展示截图
```

## 如何新增一个目的地

1. 把图片放进 `site/assets/img/<id>.webp`（建议 1280–1600px 宽，<400KB）。
2. 在 `site/js/data.js` 的 `spots` 数组里加一条：

```js
{
  "id": "my-spot",
  "name": "新景点",
  "province": "广西",
  "provinceId": "guangxi",
  "city": "柳州",
  "lng": 109.60,
  "lat": 25.78,
  "tags": ["山水", "人文"],
  "days": 1,
  "rating": 4.7,
  "img": "assets/img/my-spot.webp",
  "tag": "四字徽标",
  "subtitle": "一句短标语",
  "desc": "60–90 字的具体描述",
  "tips": "一句实用建议",
  "best": "4–10月",
  "duration": "半日至一日"
}
```

3. 把图片作者、许可与来源页补进 `credits` 与 `site/CREDITS.md`。
4. 刷新即可：地图光点、风景卡片、省区筛选、搜索、小导游与统计都会自动更新。

---

## 数据与素材来源

- **地图边界**：阿里云 DataV GeoAtlas（仅作示意，不代表官方勘界）
- **图片**：Wikimedia Commons，遵循 CC BY / CC BY-SA / CC0 / Public Domain 等各自许可，详见 [`site/CREDITS.md`](site/CREDITS.md)
- **配乐**：HappyShrimp 2.0 生成
- **视频配音**：千问 `qwen-audio-3.0-tts-plus`（Token Plan）
- **文字与代码**：本项目原创

## 许可

- 代码与原创文案：[MIT](LICENSE)
- 图片素材：各自 CC 许可（见 [`site/CREDITS.md`](site/CREDITS.md)）
- 配乐与视频：AI 生成，欢迎在注明来源的前提下分享传播

## 参与

欢迎 Issue / PR：补充你家乡的景点、修正文案、优化交互与无障碍，或者分享你去南方的路线与照片。
如果你是第一次做贡献（不认识代码也没关系），可以直接开一个 Issue，把「城市 + 景点名 + 一段介绍 + 一张你拍的照片」发出来，我们一起来把它放进地图。

---

**如果这个图鉴让你想起某段旅程，或者帮上了你的下一次出发，欢迎点一个 Star ⭐**
