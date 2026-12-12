# NOËL 折叠圣诞树

```powershell
npm ci
npm run dev
```

打开 [本机预览](http://127.0.0.1:5173/)。拖动树身打开相册，拖动空处转动视角。照片可通过按钮批量选择，也可直接拖入场景。`Esc` 折回树，方向键切换照片。

开场约 3.5 秒，星河会逐层聚成当前风格的树。树合上时点右上角「重播星河」可以重看。拖动或切换形态可直接跳过，系统开启减少动态效果时自动略过开场。

点按悬浮水晶球，或用手势对准球体、捏合后松开，即可查看大图。球内预览居中裁切，打开后可看完整照片。每组最多显示 4 张，通过大图或相册翻页即可切换到下一组。关闭大图可回到原场景。

点「粒子形态」，树会先聚成绿色的光点树，随后礼盒、彩球和雪粒向四周散开，中心保留金色树星和螺旋灯带。开启减少动态效果时直接显示散开后的场景。点「恢复立体」切回。

对准悬浮的粒子照片，捏住约三分之一秒，照片会在星光中放大，松手就回到原位。短捏后松开或直接点按，可打开完整大图，在大图中捏住移动。放大前明显移开、握拳或丢失追踪会取消选择。

粒子树合上时，照片超过 4 张可张掌停一下再快速横挥，左挥看下一组，右挥看上一组。展开后的粒子相册按两列显示，横挥一次切换一张。大图中握拳返回粒子树。

也可以开启手势，在树合上时伸直食指和小指，收起中指和无名指，保持约半秒。持续保持只切换一次，张开手掌后再做一次即可切回。相册或大图打开、拖动、捏合、握拳时不会切换形态。

开启手势后，将光标移到树身，捏住再往外拉，松手展开。相册里张掌停一下再快速横挥，左挥看下一张，右挥看上一张。捏合查看大图，握拳折回。树合上时比耶停半秒换一种风格，放下手势后可以再换。桌面本机可用 localhost。通过手机访问时，以 HTTPS 提供页面并在浏览器中授权摄像头。

```powershell
npm run build
npm run preview
```

构建输出在 `dist/`，可以放在静态站点的子路径。照片通过 IndexedDB 保存在当前浏览器。示例照片使用生成图，手势模型与 WASM 随站点提供，相机画面在浏览器内推理。 [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web)

示例图位于 [public/media/winter-photos.png](public/media/winter-photos.png)，由内置 ImageGen 生成。提示词如下。

> Create a clean 2-by-2 contact sheet of four original photorealistic travel photographs, intended to be split into four equal images for a small interactive winter exhibition. Absolutely no typography, graphics, borders, seams wider than zero, captions or marks. Left top is an amber-lit snowy wooden cabin nestled between dark snow-covered firs under deep midnight blue, cinematic. Right top is a dark alpine mountain and icy lake under violet aurora at blue hour. Left bottom is a golden train with lit windows crossing a snowy pine forest at twilight in the distance, warmly cinematic. Right bottom is a tight photo of frosted tree branches and soft amber holiday lights in dark evergreen needles. Distinct resulting individual photographs, naturally detailed. Place each scene exactly within its quadrant, four equally-sized landscape views, no overlapping. Midnight blue, pale cyan and amber energy. Wide landscape overall composition.
