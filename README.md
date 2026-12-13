# NOËL 折叠圣诞树

## 本机启动

安装 Node.js 22 或 24（含 npm）。在项目目录打开终端，依次运行以下命令。

```powershell
npm ci
npm run dev -- --port 8000 --strictPort
```

打开 [本机 8000 端口](http://127.0.0.1:8000/)。如果终端提示 8000 端口已占用，请关闭占用该端口的程序后重试。使用完毕后，在终端按 `Ctrl+C` 停止服务。

## 手机访问与域名转发

通过反向代理或隧道提供 HTTPS 入口时，将请求转发到 `http://127.0.0.1:8000/`。项目已在 `vite.config.js` 的 `server.allowedHosts` 中允许 `51kx2921dw64.vicp.fun`。如更换转发域名并收到 `Blocked request`，请把新域名的完整主机名加入该列表，无需填写协议或端口。

在手机上打开 HTTPS 入口，点页面上的「开启手势」并允许浏览器访问摄像头。鼠标和触屏操作无需开启摄像头。

## 操作说明

拖动树身打开相册，拖动空处转动视角。照片可通过按钮批量选择，也可直接拖入场景。`Esc` 折回树，方向键切换照片。图文步骤见 [Word 操作手册](NO%C3%8BL%20%E6%8A%98%E5%8F%A0%E5%9C%A3%E8%AF%9E%E6%A0%91%E6%93%8D%E4%BD%9C%E6%89%8B%E5%86%8C.docx)。

开场约 3.5 秒，星河会逐层聚成当前风格的树。树合上时点右上角「重播星河」可以重看。拖动或切换形态可直接跳过，系统开启减少动态效果时自动略过开场。

点按悬浮水晶球，或用手势对准球体、捏合后松开，即可查看大图。球内预览居中裁切，打开后可看完整照片。每组最多显示 4 张，通过大图或相册翻页即可切换到下一组。关闭大图可回到原场景。

点「粒子形态」，光点会聚成两只麋鹿和雪橇。雪橇飞过后，银紫色光点沿螺旋光轨从底部聚成圣诞树。点右上角「重播雪橇」可以重看，点「恢复立体」切回。开启减少动态效果时直接显示成形的粒子树。

开启手势后，等粒子树成形，张开手掌停约一秒可把树散成星尘，再握拳召回雪橇。雪橇飞行时，张掌移动可微调方向。

对准悬浮的粒子照片，捏住约三分之一秒，照片会在星光中放大，松手就回到原位。短捏后松开或直接点按，可打开完整大图，在大图中捏住移动。放大前明显移开、握拳或丢失追踪会取消选择。

粒子树合上时，照片超过 4 张可张掌停一下再快速横挥，左挥看下一组，右挥看上一组。展开后的粒子相册按两列显示，横挥一次切换一张。大图中握拳返回粒子树。

也可以开启手势，在树合上时伸直食指和小指，收起中指和无名指，保持约半秒。持续保持只切换一次，张开手掌后再做一次即可切回。相册或大图打开、拖动、捏合、握拳时不会切换形态。

开启手势后，将光标移到树身，捏住再往外拉，松手展开。相册里张掌停一下再快速横挥，左挥看下一张，右挥看上一张。捏合查看大图，握拳折回。树合上时比耶停半秒换一种风格，放下手势后可以再换。

### 五树联动

先回到合拢的立体树，点「开启手势」。伸直食指、中指、无名指，收起小指，拇指与食指分开，稳定保持约半秒。五款树会一起出现，当前款位于中央。

| 操作 | 效果 |
| --- | --- |
| 张掌左右移动 | 五棵树同步转动，停手就停转 |
| 张掌上下移动 | 五道光环沿树身同步升降 |
| 比耶停半秒 | 换下一款树到中央 |
| 握拳 | 返回中央那棵树 |

单树下也可以张掌旋转和移动光环。相册和粒子形态下保留原来的翻页、散开和雪橇控制。

不用摄像头时可点「五树联动」，左右或上下拖动控制旋转和光环，点下方主题卡切换主树，点「返回单树」或按 `Esc` 退出。

## 构建与预览

先停止占用 8000 端口的开发服务，再运行以下命令，在同一个本机地址预览构建结果。

```powershell
npm run build
npm run preview -- --port 8000 --strictPort
```

构建输出在 `dist/`，可以放在静态站点的子路径。照片通过 IndexedDB 保存在当前浏览器。示例照片使用生成图，手势模型与 WASM 随站点提供，相机画面在浏览器内推理。 [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web)

示例图位于 [public/media/winter-photos.png](public/media/winter-photos.png)，由内置 ImageGen 生成。提示词如下。

> Create a clean 2-by-2 contact sheet of four original photorealistic travel photographs, intended to be split into four equal images for a small interactive winter exhibition. Absolutely no typography, graphics, borders, seams wider than zero, captions or marks. Left top is an amber-lit snowy wooden cabin nestled between dark snow-covered firs under deep midnight blue, cinematic. Right top is a dark alpine mountain and icy lake under violet aurora at blue hour. Left bottom is a golden train with lit windows crossing a snowy pine forest at twilight in the distance, warmly cinematic. Right bottom is a tight photo of frosted tree branches and soft amber holiday lights in dark evergreen needles. Distinct resulting individual photographs, naturally detailed. Place each scene exactly within its quadrant, four equally-sized landscape views, no overlapping. Midnight blue, pale cyan and amber energy. Wide landscape overall composition.
