import "./styles.css";
import { displayPhoto, importPhoto, loadAlbum, loadDemos, photoLimit, saveAlbum, type DisplayPhoto, type Photo } from "./photos";
import { TreeScene } from "./scene";
import { themes, type Theme } from "./themes";
import type { GestureCamera } from "./gestures";
import type { HandSample } from "./hand-tracking";
import type { SceneGesture, SceneGestureMode } from "./scene-gestures";
import { createGestureCheck } from "./gesture-check";
import { createPhotoDrag } from "./photo-drag";

const icons = {
  star: '<path d="M12 2c1.4 6.1 3.9 8.6 10 10-6.1 1.4-8.6 3.9-10 10-1.4-6.1-3.9-8.6-10-10 6.1-1.4 8.6-3.9 10-10Z"/>',
  particles: '<path d="M12 2.5v1m0 17v1m-9.5-9.5h1m17 0h1m-6.9-6.1 1.9-1.9M7.5 17.4l-1.9 1.9m13.7-.1-1.9-1.9M5.6 5.6l1.9 1.9"/><circle cx="12" cy="12" r="2.4"/>',
  camera: '<rect x="3" y="5" width="13" height="14" rx="3"/><path d="m16 9 4.5-3v12L16 15"/>',
  add: '<path d="M12 15V3m-4 4 4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  right: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  left: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  reset: '<path d="M3 13a8.5 8.5 0 1 1 2 5.5M3 5v8h8"/>',
  photos: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m5 16 5-5 3 3 2-2 4 4"/><circle cx="16" cy="9" r="1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5M8 10.5h5m-2.5-2.5v5"/>',
};

function icon(name: keyof typeof icons) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

function get<E extends HTMLElement = HTMLElement>(id: string): E {
  return document.getElementById(id) as E;
}

get("app").innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">${icon("star")}</span>
        <span class="brand-word">NOËL</span>
        <span class="brand-rule" aria-hidden="true"></span>
        <span class="brand-caption">互动圣诞装置</span>
      </div>
      <div class="actions">
        <button class="button" id="camera-toggle" aria-pressed="false">${icon("camera")}<span id="camera-label">开启手势</span></button>
        <button class="button button--solid" id="add-photos">${icon("add")}导入照片</button>
        <input id="photo-input" type="file" accept="image/*" multiple hidden />
      </div>
    </header>
    <main>
      <section class="stage" id="stage" aria-labelledby="title">
        <div class="village-sky" aria-hidden="true"></div>
        <div class="scene" id="scene" aria-label="3D 圣诞树展示。拖动树身展开相册，拖动背景旋转视角。"></div>
        <button class="button" id="leave-linked" hidden>${icon("left")}返回单树</button>
        <div class="stage-copy">
          <p class="theme-tag" id="current-theme">极光雪镇</p>
          <h1 id="title"><span>折叠</span><br />圣诞树</h1>
          <p class="intro" id="intro">把照片折进树里，再亲手展开。</p>
          <div class="stage-actions">
            <button class="button button--hero" id="open-album" disabled><span id="open-label">展开相册</span>${icon("right")}</button>
            <button class="button button--shape" id="particle-form" aria-pressed="false" disabled>${icon("particles")}<span id="particle-label">粒子形态</span></button>
          </div>
        </div>
        <button id="replay-birth" hidden>${icon("reset")}<span id="replay-label">重播星河</span></button>
        <p class="stage-guide" id="stage-guide">点水晶球看照片 · 拖动树身展开 · 拖动空处旋转</p>
        <div class="stage-badge"><i></i><span id="stage-status">正在加载照片</span></div>
        <nav class="nav-photos" id="nav-photos" aria-label="相册导航" hidden>
          <button class="button button--icon" id="previous" aria-label="上一张">${icon("left")}</button>
          <span class="photo-count" id="photo-count" aria-live="polite"></span>
          <button class="button button--icon" id="next" aria-label="下一张">${icon("right")}</button>
          <button class="button button--icon" id="zoom-photo" aria-label="查看大图">${icon("zoom")}</button>
        </nav>
        <div class="camera" id="camera-preview" hidden>
          <video id="camera-video" autoplay playsinline muted></video>
          <span class="camera-status" id="camera-status">将手放入画面</span>
        </div>
        <span class="hand-cursor" id="hand-cursor" aria-hidden="true" hidden></span>
      </section>
      <section aria-labelledby="theme-heading">
        <div class="mode-bar">
          <h2 id="theme-heading">树的形态</h2>
          <button id="link-trees" aria-pressed="false" disabled>${icon("star")}五树联动</button>
          <button id="manage-photos">${icon("photos")}<span id="manage-label">管理照片</span></button>
        </div>
        <div class="themes" id="themes">
          ${themes.map((theme, index) => `
            <button class="theme-card" data-theme="${theme.id}" aria-pressed="${index === 0}">
              <img class="theme-art" alt="" style="--tile:${theme.glow}" />
              <span class="theme-card-text"><strong>${theme.name}</strong><small>${theme.detail}</small></span>
            </button>`).join("")}
        </div>
      </section>
    </main>
  </div>
  <div class="toast" id="toast" role="status" hidden></div>
  <dialog id="manager" aria-labelledby="manager-title">
    <div class="dialog-head"><h2 id="manager-title">管理照片</h2><button class="button button--icon" id="close-manager" aria-label="关闭照片管理">${icon("close")}</button></div>
    <p class="manager-summary" id="manager-summary"></p>
    <ul class="manager-list" id="manager-list"></ul>
    <div class="manager-actions"><button class="button button--solid" id="manager-add">${icon("add")}添加照片</button></div>
  </dialog>
  <dialog id="lightbox" class="lightbox" aria-labelledby="lightbox-title">
    <div class="dialog-head"><h2 id="lightbox-title"></h2><button class="button button--icon" id="close-lightbox" aria-label="关闭大图">${icon("close")}</button></div>
    <p class="lightbox-hint" id="lightbox-hint">按住照片拖动</p>
    <div class="lightbox-viewer" id="lightbox-viewer">
      <img id="large-photo" alt="" draggable="false" />
    </div>
    <div class="lightbox-nav">
      <button class="button button--icon" id="large-previous" aria-label="上一张大图">${icon("left")}</button>
      <span class="photo-count" id="large-count" aria-live="polite"></span>
      <button class="button button--icon" id="large-next" aria-label="下一张大图">${icon("right")}</button>
    </div>
  </dialog>`;

const stage = get("stage");
const viewport = get("scene");
const themeButtons = [...get("themes").querySelectorAll<HTMLButtonElement>("button")];
const photoInput = get<HTMLInputElement>("photo-input");
const openButton = get<HTMLButtonElement>("open-album");
const particleButton = get<HTMLButtonElement>("particle-form");
const cameraButton = get<HTMLButtonElement>("camera-toggle");
const linkButton = get<HTMLButtonElement>("link-trees");
const leaveButton = get<HTMLButtonElement>("leave-linked");
const lightbox = get<HTMLDialogElement>("lightbox");
const largePhoto = get<HTMLImageElement>("large-photo");
const photoDrag = createPhotoDrag(get("lightbox-viewer"), largePhoto);
const manager = get<HTMLDialogElement>("manager");
const handCursor = get("hand-cursor");
const gestureCheck = createGestureCheck(document.querySelector("main")!);
let activeTheme: Theme = themes[0];
let personal: DisplayPhoto[] = [];
let demo: DisplayPhoto[] = [];
let albumIndex = 0;
let isOpen = false;
let linked = false;
let importing = false;
let cameraState: "off" | "loading" | "on" = "off";
let cameraRequest = 0;
let gestures: GestureCamera | undefined;
let toastTimer: ReturnType<typeof setTimeout>;
let pendingSave = Promise.resolve();
const savedAlbum = loadAlbum().then((photos) => photos.map(displayPhoto)).catch(() => [] as DisplayPhoto[]);
let scene: TreeScene | undefined;

try {
  scene = new TreeScene(viewport);
  particleButton.disabled = false;
  linkButton.disabled = false;
  get("replay-birth").hidden = false;
} catch {
  const fallback = document.createElement("p");
  fallback.className = "fallback";
  fallback.textContent = "此设备暂时无法渲染 3D。可以继续导入和浏览照片。";
  viewport.append(fallback);
  get("stage-guide").textContent = "使用相册按钮浏览照片";
}

function album() { return personal.length > 0 ? personal : demo; }

function notify(message: string) {
  clearTimeout(toastTimer);
  const toast = get("toast");
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4400);
}

function changeTheme(theme: Theme, initial = false) {
  if (!initial) scene?.finishBirth();
  activeTheme = theme;
  stage.classList.toggle("is-village", theme.id === "aurora");
  document.documentElement.style.setProperty("--accent", theme.accent);
  document.documentElement.style.setProperty("--stage-secondary", theme.secondary);
  document.documentElement.style.setProperty("--stage-glow", theme.glow);
  get("current-theme").textContent = theme.name;
  themeButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.theme === theme.id)));
  if (!initial || theme !== themes[0]) scene?.setTheme(theme);
  updateGuide();
  try { localStorage.setItem("noel-theme", theme.id); } catch { /* The current theme can still be used for this visit. */ }
}

function refresh() {
  const photos = album();
  albumIndex = Math.min(albumIndex, Math.max(0, photos.length - 1));
  updateGuide();
  openButton.disabled = !photos.length;
  get("manage-label").textContent = personal.length ? `管理照片 · ${personal.length}` : "管理照片";
  get("stage-status").textContent = photos.length
    ? `${personal.length ? "我的相册" : "示例照片"} · ${photos.length} 张`
    : "导入照片开始体验";
  const counter = `${albumIndex + 1} / ${photos.length}`;
  get("photo-count").textContent = counter;
  get("large-count").textContent = counter;
  for (const id of ["previous", "next", "large-previous", "large-next"]) {
    get<HTMLButtonElement>(id).disabled = photos.length < 2;
  }
  if (manager.open) drawManager();
}

function syncPhotos() {
  refresh();
  if (isOpen && !album().length) closeAlbum();
  void scene?.setPhotos(album());
  scene?.setFocus(albumIndex);
}

function storeAlbum() {
  const data = personal.map(({ id, name, image, thumb, accent }) => ({ id, name, image, thumb, accent }));
  pendingSave = pendingSave.then(() => saveAlbum(data)).catch(() => notify("照片可继续浏览，当前浏览器未能保存本次相册。"));
}

function openAlbum(tier = 2) {
  if (linked || !album().length) return;
  isOpen = true;
  stage.classList.add("is-open");
  get("open-label").textContent = "折回圣诞树";
  get("intro").textContent = "沿着展开的照片浏览回忆。";
  get("nav-photos").hidden = false;
  updateGuide();
  scene?.clearHover();
  scene?.open(tier, albumIndex);
  refresh();
  if (!scene) showPhoto(albumIndex);
}

function closeAlbum() {
  isOpen = false;
  stage.classList.remove("is-open");
  get("open-label").textContent = "展开相册";
  get("intro").textContent = "把照片折进树里，再亲手展开。";
  get("nav-photos").hidden = true;
  updateGuide();
  scene?.close();
}

function showPhoto(index: number) {
  const photo = album()[index];
  if (!photo) return;
  albumIndex = index;
  scene?.setFocus(index);
  get("lightbox-title").textContent = photo.name;
  if (!lightbox.open || largePhoto.src !== photo.url) photoDrag.reset();
  largePhoto.src = photo.url;
  largePhoto.alt = photo.name;
  refresh();
  if (!lightbox.open) lightbox.showModal();
}

function movePhoto(direction: number) {
  const count = album().length;
  if (!count) return;
  albumIndex = (albumIndex + direction + count) % count;
  scene?.setFocus(albumIndex);
  if (lightbox.open) showPhoto(albumIndex);
  else refresh();
}

function drawManager() {
  const list = get("manager-list");
  get("manager-summary").textContent = personal.length
    ? `${personal.length} / ${photoLimit} 张 · 保存在当前浏览器`
    : `当前使用示例照片。添加自己的照片后即可逐张排序或删除，最多 ${photoLimit} 张。`;
  list.replaceChildren(...personal.map((photo, index) => {
    const row = document.createElement("li");
    row.className = "manager-row";
    const preview = new Image();
    preview.src = photo.thumbUrl;
    preview.alt = "";
    const name = document.createElement("span");
    name.textContent = photo.name;
    name.title = photo.name;
    const actions = [
      { iconName: "up", label: "上移", disabled: index === 0, run: () => moveInAlbum(index, -1) },
      { iconName: "down", label: "下移", disabled: index === personal.length - 1, run: () => moveInAlbum(index, 1) },
      { iconName: "close", label: "删除", disabled: false, run: () => removeFromAlbum(index) },
    ] as const;
    row.append(preview, name, ...actions.map((action) => {
      const button = document.createElement("button");
      button.className = "button button--icon";
      button.innerHTML = icon(action.iconName);
      button.setAttribute("aria-label", `${action.label} ${photo.name}`);
      button.disabled = action.disabled;
      button.addEventListener("click", action.run);
      return button;
    }));
    return row;
  }));
}

function moveInAlbum(index: number, offset: number) {
  const nextIndex = index + offset;
  if (!personal[nextIndex]) return;
  [personal[index], personal[nextIndex]] = [personal[nextIndex], personal[index]];
  storeAlbum();
  syncPhotos();
}

function removeFromAlbum(index: number) {
  const [photo] = personal.splice(index, 1);
  if (!photo) return;
  URL.revokeObjectURL(photo.url);
  URL.revokeObjectURL(photo.thumbUrl);
  storeAlbum();
  syncPhotos();
}

async function addFiles(files: File[]) {
  if (importing || !files.length) return;
  importing = true;
  let added = 0;
  let skipped = 0;
  let invalid = 0;
  try {
    await savedAlbum;
    if (personal.length >= photoLimit) { notify(`相册已有 ${photoLimit} 张照片，可以先删除几张。`); return; }
    for (const file of files) {
      if (personal.length >= photoLimit) { skipped++; continue; }
      try {
        const photo = await importPhoto(file);
        personal.push(displayPhoto(photo));
        added++;
      } catch {
        invalid++;
      }
    }
    if (added) {
      storeAlbum();
      syncPhotos();
    }
    const summary = [
      added ? `已导入 ${added} 张` : "",
      skipped ? `${skipped} 张超过相册容量` : "",
      invalid ? `${invalid} 张无法读取，请试试 JPG、PNG 或 WebP` : "",
    ].filter(Boolean).join("，");
    if (summary) notify(summary);
  } finally {
    importing = false;
  }
}

function setLinked(enabled: boolean) {
  if (!scene || linked === enabled || isOpen || handGrab || pointerGrab || scene.particleState !== "solid") return;
  linked = enabled;
  scene.setLinked(enabled);
  stage.classList.toggle("is-linked", linked);
  linkButton.setAttribute("aria-pressed", String(linked));
  leaveButton.hidden = !linked;
  viewport.setAttribute("aria-label", linked ? "五棵圣诞树联动。左右拖动同步旋转，上下拖动调整光环。"
    : "3D 圣诞树展示。拖动树身展开相册，拖动背景旋转视角。");
  handCursor.hidden = true;
  updateGuide();
}
linkButton.addEventListener("click", () => setLinked(!linked));
leaveButton.addEventListener("click", () => setLinked(false));
get("replay-birth").addEventListener("click", () => {
  if (pointerGrab || handGrab) return;
  if (particleButton.getAttribute("aria-pressed") === "true") scene?.replaySleigh();
  else scene?.replayBirth();
});
themeButtons.forEach((button, index) => button.addEventListener("click", () => changeTheme(themes[index])));
get("add-photos").addEventListener("click", () => photoInput.click());
get("manager-add").addEventListener("click", () => photoInput.click());
photoInput.addEventListener("change", () => {
  void addFiles(Array.from(photoInput.files ?? []));
  photoInput.value = "";
});
get("manage-photos").addEventListener("click", () => { scene?.steerTrees(); drawManager(); manager.showModal(); });
get("close-manager").addEventListener("click", () => manager.close());
get("close-lightbox").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("close", () => { if (!lightbox.open) photoDrag.reset(); });
get("previous").addEventListener("click", () => movePhoto(-1));
get("next").addEventListener("click", () => movePhoto(1));
get("large-previous").addEventListener("click", () => movePhoto(-1));
get("large-next").addEventListener("click", () => movePhoto(1));
get("zoom-photo").addEventListener("click", () => showPhoto(albumIndex));
openButton.addEventListener("click", () => isOpen ? closeAlbum() : openAlbum(scene?.tierForAlbum()));
function toggleParticleForm() {
  const enabled = particleButton.getAttribute("aria-pressed") !== "true";
  scene?.setParticleForm(enabled);
  particleButton.setAttribute("aria-pressed", String(enabled));
  get("particle-label").textContent = enabled ? "恢复立体" : "粒子形态";
  get("replay-label").textContent = enabled ? "重播雪橇" : "重播星河";
  stage.classList.toggle("is-particle", enabled);
  updateGuide();
  return enabled;
}
particleButton.addEventListener("click", toggleParticleForm);
for (const dialog of [manager, lightbox]) {
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
}

stage.addEventListener("dragover", (event) => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  stage.classList.add("is-drop");
});
stage.addEventListener("dragleave", (event) => {
  if (!(event.relatedTarget instanceof Node) || !stage.contains(event.relatedTarget)) stage.classList.remove("is-drop");
});
stage.addEventListener("drop", (event) => {
  event.preventDefault();
  stage.classList.remove("is-drop");
  void addFiles(Array.from(event.dataTransfer?.files ?? []));
});

interface Grab {
  card: number;
  orb: number;
  x: number;
  y: number;
  lastX: number;
  tier: number;
  amount: number;
  distance: number;
}
interface HandGrab extends Grab {
  heldSince: number;
  previewing?: boolean;
  outsideSince?: number;
  selectionCancelled?: boolean;
  axis?: { x: number; y: number };
  ready: boolean;
}
let pointerGrab: Grab | undefined;
let pointerId: number | undefined;
let handGrab: HandGrab | undefined;
let lastPinch = false;
let lastFist = false;

function grabAt(x: number, y: number): Grab {
  if (linked) return { x, y, lastX: x, tier: -1, orb: -1, card: -1, amount: 0, distance: 0 };
  const card = scene?.pickCard(x, y) ?? -1;
  const orb = scene?.pickOrb(x, y) ?? -1;
  scene?.finishBirth();
  const tier = isOpen || orb >= 0 || !album().length ? -1 : scene?.pickLayer(x, y) ?? -1;
  if (tier >= 0) scene?.pull(tier, 0);
  return { x, y, lastX: x, tier, orb, card, amount: 0, distance: 0 };
}

function moveGrab(grab: Grab, x: number, y: number) {
  grab.distance = Math.hypot(x - grab.x, (y - grab.y) * .72);
  if (linked) {
    const rect = viewport.getBoundingClientRect();
    scene?.steerTrees({ turn: (grab.lastX - x) * 6.5 / rect.width, height: Math.max(0, Math.min(1, (rect.bottom - y) / rect.height)) });
  } else if (grab.tier >= 0) {
    grab.amount = Math.min(1, grab.distance / Math.min(192, viewport.clientWidth * .48));
    scene?.pull(grab.tier, grab.amount);
  } else if (!isOpen) {
    scene?.rotate((grab.lastX - x) * .009);
  }
  grab.lastX = x;
}

function releaseGrab(grab: Grab, x: number, y: number) {
  if (grab.orb >= 0) {
    if (Math.hypot(x - grab.x, y - grab.y) < 10 && grab.distance < 10) showPhoto(grab.orb);
    return;
  }
  if (isOpen) {
    if (grab.card >= 0 && grab.distance < 10 && scene?.pickCard(x, y) === grab.card) showPhoto(grab.card);
    return;
  }
  if (grab.tier < 0) return;
  if (grab.amount > .52 || grab.distance < 5) openAlbum(grab.tier);
  else scene?.close();
}

viewport.addEventListener("pointerdown", (event) => {
  if (!scene || pointerGrab || event.button !== 0 || handGrab) return;
  scene.steerTrees();
  pointerId = event.pointerId;
  pointerGrab = grabAt(event.clientX, event.clientY);
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add("is-grabbed");
});
viewport.addEventListener("pointermove", (event) => {
  if (pointerGrab && event.pointerId === pointerId) moveGrab(pointerGrab, event.clientX, event.clientY);
  else if (!handGrab && !linked) scene?.hover(event.clientX, event.clientY);
});
viewport.addEventListener("pointerup", (event) => {
  if (!pointerGrab || event.pointerId !== pointerId) return;
  releaseGrab(pointerGrab, event.clientX, event.clientY);
  scene?.steerTrees();
  pointerGrab = undefined;
  pointerId = undefined;
  viewport.classList.remove("is-grabbed");
});
function cancelPointer(event: PointerEvent) {
  if (!pointerGrab || event.pointerId !== pointerId) return;
  scene?.steerTrees();
  if (!isOpen) scene?.close();
  pointerGrab = undefined;
  pointerId = undefined;
  viewport.classList.remove("is-grabbed");
}
viewport.addEventListener("pointercancel", cancelPointer);
viewport.addEventListener("lostpointercapture", cancelPointer);
viewport.addEventListener("pointerleave", () => { if (!pointerGrab && !handGrab) scene?.clearHover(); });

document.addEventListener("keydown", (event) => {
  if (manager.open) return;
  if (event.key === "Escape" && linked) setLinked(false);
  if ((isOpen || lightbox.open) && event.key === "ArrowLeft") { event.preventDefault(); movePhoto(-1); }
  if ((isOpen || lightbox.open) && event.key === "ArrowRight") { event.preventDefault(); movePhoto(1); }
  if (event.key === "Escape" && isOpen && !lightbox.open) closeAlbum();
});

function dragHand(grab: HandGrab, x: number, y: number, width: number) {
  const dx = x - grab.x;
  const dy = (y - grab.y) * .80;
  const deadZone = Math.max(8, Math.min(15, width * .025));
  grab.distance = Math.hypot(dx, dy);
  if (grab.orb >= 0 || grab.card >= 0) {
    const now = performance.now();
    if (grab.previewing) return;
    if (grab.distance > 22) {
      grab.outsideSince ??= now;
      if (now - grab.outsideSince >= 80) grab.selectionCancelled = true;
    } else if (grab.distance < 16) grab.outsideSince = undefined;
    if (grab.orb >= 0 && !grab.selectionCancelled && grab.distance < 22 && now - grab.heldSince >= 320 &&
        particleButton.getAttribute("aria-pressed") === "true") {
      grab.previewing = true;
      scene?.previewParticle(grab.orb);
      gestureCheck?.record("orb", grab.orb, grab.distance);
    }
    return;
  }
  if (grab.tier < 0) return;
  if (!grab.axis && grab.distance > deadZone) grab.axis = { x: dx / grab.distance, y: dy / grab.distance };
  const pull = grab.axis ? dx * grab.axis.x + dy * grab.axis.y : 0;
  grab.amount = Math.max(0, Math.min(1, (pull - deadZone) / Math.min(165, width * .40)));
  const ready = grab.amount >= (grab.ready ? .44 : .58);
  if (ready && !grab.ready) gestureCheck?.record("ready");
  grab.ready = ready;
  scene?.pull(grab.tier, grab.amount);
}

function sceneGestureMode(): SceneGestureMode {
  if (cameraState !== "on" || manager.open || pointerGrab || handGrab || photoDrag.active) return "blocked";
  if (isOpen || lightbox.open) return album().length > 1 ? "album" : "blocked";
  if (linked) return "linked";
  if (particleButton.getAttribute("aria-pressed") === "true") {
    return scene?.particleState === "tree" && album().length > 4 ? "particle-pages" : "particles";
  }
  return "tree";
}

function applySceneGesture(action: SceneGesture) {
  const mode = sceneGestureMode();
  const tree = mode === "tree" || mode === "particles" || mode === "particle-pages";
  if (action === "link-trees" && mode === "tree") {
    setLinked(true);
  } else if (action === "next-theme" && (tree || mode === "linked")) {
    changeTheme(themes[(themes.indexOf(activeTheme) + 1) % themes.length]);
    gestureCheck?.record("theme");
  } else if (action === "toggle-particles" && tree) {
    const enabled = toggleParticleForm();
    gestureCheck?.record(enabled ? "particles" : "solid");
  } else if (action === "scatter-particles" && (mode === "particles" || mode === "particle-pages")) {
    scene?.scatterParticles();
  } else if ((action === "next-group" || action === "previous-group") && mode === "particle-pages") {
    const groups = Math.ceil(album().length / 4);
    const direction = action === "next-group" ? 1 : -1;
    albumIndex = ((Math.floor(albumIndex / 4) + direction + groups) % groups) * 4;
    scene?.clearHover();
    scene?.setFocus(albumIndex);
    gestureCheck?.record(direction > 0 ? "nextGroup" : "previousGroup");
    refresh();
  } else if ((action === "next-photo" || action === "previous-photo") && mode === "album") {
    movePhoto(action === "next-photo" ? 1 : -1);
    gestureCheck?.record(action === "next-photo" ? "swipeNext" : "swipePrevious");
  }
}

function applyHand(sample: HandSample | null) {
  scene?.steerSleigh(!isOpen && !lightbox.open && !manager.open && !pointerGrab && !handGrab ? sample?.openPalm : undefined);
  const mode = sceneGestureMode();
  if (!pointerGrab) scene?.steerTrees(mode === "tree" || mode === "linked" ? sample?.treeMotion : undefined);
  if (linked) {
    handCursor.hidden = true;
    if (mode === "linked" && sample?.fist && !lastFist) setLinked(false);
    else if (mode === "linked" && sample?.action === "next-theme") applySceneGesture(sample.action);
    lastFist = !!sample?.fist;
    lastPinch = !!sample?.pinch;
    get("camera-status").textContent = sample?.treeMotion ? "五树同步中" : "张开手掌联动";
    return;
  }
  if (lightbox.open) {
    handCursor.hidden = true;
    if (sample) gestureCheck?.frame();
    if (!sample) {
      photoDrag.endHand();
      lastFist = lastPinch = false;
      return;
    }
    if (sample.fist && !lastFist) {
      photoDrag.endHand();
      gestureCheck?.record("fist");
      lightbox.close();
      if (isOpen) { closeAlbum(); gestureCheck?.record("fold"); }
    } else if (sample.pinch && !sample.fist) {
      if (!lastPinch) photoDrag.beginHand(sample);
      else photoDrag.moveHand(sample);
    } else {
      photoDrag.endHand();
      if (sample.action && !sample.fist && !lastPinch && !lastFist) applySceneGesture(sample.action);
    }
    lastFist = sample.fist;
    lastPinch = sample.pinch;
    return;
  }
  if (!sample || !scene || pointerGrab || manager.open) {
    handCursor.hidden = true;
    if (handGrab && handGrab.orb >= 0) gestureCheck?.record("orbLost", handGrab.orb, handGrab.distance);
    if (handGrab?.tier !== undefined && handGrab.tier >= 0 && !isOpen) {
      scene?.close();
      gestureCheck?.record("cancel");
    }
    if (lastPinch || !sample) scene?.clearHover();
    handGrab = undefined;
    lastPinch = false;
    lastFist = false;
    if (cameraState === "on") get("camera-status").textContent = "将手放入画面";
    return;
  }
  const rect = scene.canvasBounds();
  const stageRect = stage.getBoundingClientRect();
  const x = rect.left + Math.max(.02, Math.min(.98, (sample.x - .5) * 1.34 + .5)) * rect.width;
  const y = rect.top + Math.max(.02, Math.min(.98, (sample.y - .5) * 1.38 + .5)) * rect.height;
  handCursor.hidden = false;
  handCursor.style.left = `${x - stageRect.left}px`;
  handCursor.style.top = `${y - stageRect.top}px`;
  handCursor.classList.toggle("is-down", sample.pinch);
  const target = handGrab?.tier ?? scene.hover(x, y);
  if (sample.fist && !lastFist) {
    gestureCheck?.record("fist");
    if (handGrab && handGrab.orb >= 0) gestureCheck?.record("orbFist", handGrab.orb, handGrab.distance);
    if (isOpen) { closeAlbum(); gestureCheck?.record("fold"); }
    else if (!handGrab) scene.gatherParticles();
    if (handGrab) scene.close();
    handGrab = undefined;
  }
  if (sample.pinch && !lastPinch && !sample.fist) {
    const grab = grabAt(x, y);
    if (grab.tier >= 0 || grab.orb >= 0 || isOpen) handGrab = { ...grab, heldSince: performance.now(), ready: false };
    if (grab.orb >= 0) gestureCheck?.record("orbStart", grab.orb);
    if (!isOpen && grab.orb < 0) gestureCheck?.record(grab.tier >= 0 ? "grab" : "emptyPinch");
  }
  if (sample.pinch && handGrab) dragHand(handGrab, x, y, rect.width);
  if (gestureCheck) {
    const orb = !!handGrab && handGrab.orb >= 0;
    const motion = orb || (handGrab && handGrab.tier >= 0 && handGrab.amount < .08) ? sample.motion : undefined;
    const pixels = (delta: { x: number; y: number }) => Math.hypot(delta.x * rect.width * 1.34, delta.y * rect.height * 1.38);
    gestureCheck.frame(motion && pixels(motion.raw), motion && pixels(motion.filtered), orb);
  }
  if (!sample.pinch && handGrab) {
    if (handGrab.orb >= 0) {
      if (handGrab.previewing) {
        scene.clearHover();
      } else if (!handGrab.selectionCancelled && handGrab.distance < 22) {
        showPhoto(handGrab.orb);
        gestureCheck?.record("orb", handGrab.orb, handGrab.distance);
      } else gestureCheck?.record("orbMove", handGrab.orb, handGrab.distance);
    } else if (isOpen) {
      if (handGrab.card >= 0 && !handGrab.selectionCancelled && handGrab.distance < 22) {
        showPhoto(handGrab.card);
        gestureCheck?.record("card", handGrab.card);
      }
    } else if (handGrab.ready) {
      openAlbum(handGrab.tier);
      gestureCheck?.record("open");
    } else {
      scene.close();
      gestureCheck?.record("shortPull");
    }
    handGrab = undefined;
  }
  if (sample.action && !sample.pinch && !sample.fist && !lastPinch && !lastFist) {
    applySceneGesture(sample.action);
  }
  const status = linked ? "张开手掌联动"
    : handGrab?.selectionCancelled ? "已取消，松手重试"
    : sample.treeMotion ? "左右转动 · 上下点灯"
    : handGrab?.previewing ? "松手放回照片"
    : handGrab && (handGrab.orb >= 0 || handGrab.card >= 0) ? "松手查看照片"
    : viewport.matches(".is-orb, .is-card") ? "捏合查看照片"
    : isOpen ? "张掌停一下再横挥"
    : handGrab?.ready ? "松手展开"
    : handGrab ? "捏住了，往外拉"
    : scene.particleState === "scattered" ? "握拳召回雪橇"
    : scene.particleState === "flight" ? "移动手掌引导雪橇"
    : scene.particleState === "growing" ? "星光正在聚成圣诞树"
    : sample.pinch ? "松开后再对准树身"
    : target >= 0 ? "捏住这一层" : "将圆点移到树上";
  const indicator = get("camera-status");
  if (indicator.textContent !== status) indicator.textContent = status;
  lastPinch = sample.pinch;
  lastFist = sample.fist;
}

function setCameraState(state: typeof cameraState) {
  cameraState = state;
  get("camera-label").textContent = state === "loading" ? "取消开启" : state === "on" ? "关闭手势" : "开启手势";
  cameraButton.setAttribute("aria-pressed", String(state === "on"));
  cameraButton.classList.toggle("button--on", state === "on");
  get("camera-preview").hidden = state === "off";
  get("camera-status").textContent = state === "loading" ? "正在启动手势" : "将手放入画面";
  get("lightbox-hint").textContent = state === "on" ? "按住照片拖动 · 也可隔空捏住移动" : "按住照片拖动";
  if (state === "on") gestureCheck?.camera(get<HTMLVideoElement>("camera-video"));
  if (state === "off") gestureCheck?.finish();
  updateGuide();
}

function updateGuide() {
  linkButton.disabled = !scene || isOpen || particleButton.getAttribute("aria-pressed") === "true";
  if (linked) {
    get("stage-guide").textContent = cameraState === "on"
      ? "张掌左右转动 · 上下点灯 · 比耶换主树 · 握拳返回"
      : "左右拖动旋转 · 上下拖动点灯 · 点下方主题换主树";
    return;
  }
  let guide = "使用相册按钮浏览照片";
  if (scene) {
    if (cameraState === "on") guide = isOpen ? "挥手翻页 · 捏合看图 · 握拳折回" : "食指、中指、无名指伸直半秒联动五树\n张掌旋转点灯 · 捏住外拉 · 比耶换树\n食指和小指伸直半秒切换形态";
    else guide = isOpen ? "点击照片放大 · 左右切换" : "点水晶球看照片 · 拖动树身展开 · 拖动空处旋转";
    if (activeTheme.id === "aurora" && !isOpen && cameraState !== "on") {
      guide = "点金框看照片 · 拖动树身展开 · 拖动雪地旋转";
    }
    if (!isOpen && particleButton.getAttribute("aria-pressed") === "true") {
      const groups = Math.ceil(album().length / 4);
      guide = cameraState === "on" ? "张掌停住散开 · 握拳召回 · 移动手掌引导雪橇\n短捏看照片 · 长捏预览" : "点「重播雪橇」重看飞行 · 点粒子照片看大图";
      if (cameraState === "on" && groups > 1) guide += ` · 横挥换组 ${Math.floor(albumIndex / 4) + 1} / ${groups}`;
    }
  }
  get("stage-guide").textContent = guide;
}

cameraButton.addEventListener("click", async () => {
  if (!scene) { notify("当前设备无法渲染手势操控的 3D 场景。"); return; }
  const request = ++cameraRequest;
  if (cameraState !== "off") {
    gestures?.stop();
    setCameraState("off");
    return;
  }
  setCameraState("loading");
  try {
    const { GestureCamera } = await import("./gestures");
    if (request !== cameraRequest) return;
    gestures ??= new GestureCamera(get<HTMLVideoElement>("camera-video"), applyHand, () => {
      setCameraState("off");
      notify("摄像头已停止。");
    }, sceneGestureMode);
    if (await gestures.start()) setCameraState("on");
  } catch (error) {
    if (request !== cameraRequest) return;
    setCameraState("off");
    const name = error instanceof Error ? error.name : "";
    const message = !navigator.mediaDevices?.getUserMedia ? "摄像头需要 HTTPS 或本机 localhost。"
      : name === "NotAllowedError" ? "摄像头权限未开启。"
      : name === "NotFoundError" ? "没有检测到可用摄像头。"
      : name === "NotReadableError" ? "摄像头当前无法读取，请检查设备占用。"
      : "手势模型启动失败，可以继续使用鼠标或触屏。";
    notify(message);
    if (gestureCheck) get("check-camera").textContent = message;
  }
});
window.addEventListener("pagehide", () => {
  cameraRequest++;
  gestures?.stop();
  setCameraState("off");
});

async function initialize() {
  try {
    if (localStorage.getItem("noel-village-introduced")) {
      activeTheme = themes.find((theme) => theme.id === localStorage.getItem("noel-theme")) ?? themes[0];
    }
    localStorage.setItem("noel-village-introduced", "1");
  }
  catch { /* The default theme is available without local storage. */ }
  changeTheme(activeTheme, true);
  const examples = loadDemos().then((photos) => photos.map(displayPhoto)).catch(() => [] as DisplayPhoto[]);
  personal = await savedAlbum;
  refresh();
  demo = await examples;
  refresh();
  await scene?.setPhotos(album());
  scene?.makeThumbnails().forEach((url, index) => { themeButtons[index].querySelector("img")!.src = url; });
}

void initialize();
