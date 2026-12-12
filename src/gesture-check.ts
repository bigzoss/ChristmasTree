const labels = {
  grab: "捏住树身",
  emptyPinch: "空处捏合",
  ready: "达到展开距离",
  open: "松手展开",
  shortPull: "松手收回",
  fist: "握拳",
  fold: "握拳折回",
  cancel: "追踪中断，取消拖动",
  swipeNext: "左挥看下一张",
  swipePrevious: "右挥看上一张",
  theme: "比耶换风格",
  particles: "切换粒子",
  solid: "恢复立体",
  orb: "捏合查看水晶球",
  card: "捏合查看相册照片",
  nextGroup: "左挥看下一组",
  previousGroup: "右挥看上一组",
  orbStart: "捏住水晶球",
  orbMove: "移出取消",
  orbFist: "握拳取消",
  orbLost: "丢手取消",
} as const;
type Action = keyof typeof labels;

export function createGestureCheck(container: HTMLElement) {
  if (new URLSearchParams(location.search).get("gesture-test") !== "1") return;
  const panel = document.createElement("section");
  panel.className = "gesture-check";
  panel.innerHTML = `
    <h2>真实摄像头实测</h2>
    <ol>
      <li>开启手势，张掌慢慢扫过树和水晶球。普通移手不应打开照片或切换形态。</li>
      <li>依次对准左上、右上、左上水晶球，每次捏住一秒再松开，看图后握拳返回。第一次看大图时，先做一次下方粒子手势，确认没有切换。</li>
      <li>树合上时伸直食指和小指，收起中指和无名指，保持两秒。张掌一秒后再做一次，应该先切粒子再恢复立体。</li>
      <li>最后比耶一次换风格，再捏住树身外拉，松手打开相册，握拳折回。每项按指定次数做，漏识别也请保留结果。</li>
    </ol>
    <p id="check-camera">摄像头尚未开启</p>
    <p id="check-counts"></p>
    <p id="check-motion">静止捏合位移等候采样</p>
    <ol id="check-events" aria-label="最近手势事件"></ol>
    <button type="button" class="button" id="check-download" disabled>下载实测统计</button>`;
  container.append(panel);
  const counts = new Map<Action, number>();
  const log: string[] = [];
  const movements: [number, number][][] = [[], []];
  const started = performance.now();
  let frames = 0;
  let lastUpdate = 0;
  const element = (key: string) => panel.querySelector<HTMLElement>(`#check-${key}`)!;
  const download = panel.querySelector<HTMLButtonElement>("#check-download")!;
  const backupKey = "noel-gesture-check-report";
  let previousReport: string | null = null;
  try { previousReport = sessionStorage.getItem(backupKey); } catch { /* The live report is still available. */ }

  function report() {
    const summary = ["camera", "counts", "motion"].map((key) => element(key).textContent);
    return [...summary, "动作记录（先发生的在前）", ...log.slice().reverse()].join("\n");
  }

  download.addEventListener("click", () => {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([frames ? report() : previousReport ?? report()], { type: "text/plain;charset=utf-8" }));
    link.href = url;
    link.download = "noel-gesture-results.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });

  function render() {
    element("counts").textContent = `追踪 ${frames} 帧 · ${(Object.keys(labels) as Action[]).map((key) => `${labels[key]} ${counts.get(key) ?? 0}`).join(" · ")}`;
    element("motion").textContent = movements.map((samples, i) => {
      const name = i ? "水晶球" : "树身";
      if (!samples.length) return name + "暂无位移样本";
      const percentile = (index: 0 | 1, ratio: number) => {
        const ordered = samples.map((pair) => pair[index]).sort((a, b) => a - b);
        return ordered[Math.floor(ordered.length * ratio)].toFixed(1);
      };
      return `${name}捏合 ${samples.length} 帧 · 逐帧位移中位数 ${percentile(0,.5)} → ${percentile(1,.5)} px · P95 ${percentile(0,.95)} → ${percentile(1,.95)} px`;
    }).join(" ｜ ");
    download.disabled = !frames && !previousReport;
    if (frames) {
      try { sessionStorage.setItem(backupKey, report()); } catch { /* Download does not require browser storage. */ }
    }
  }
  render();
  return {
    camera(video: HTMLVideoElement) {
      const label = (video.srcObject as MediaStream | null)?.getVideoTracks()[0]?.label;
      element("camera").textContent = `已打开摄像头 · ${label || "默认视频设备"} · ${video.videoWidth} × ${video.videoHeight}`;
    },
    frame(raw?: number, filtered?: number, orb = false) {
      frames++;
      const samples = movements[Number(orb)];
      if (raw !== undefined && filtered !== undefined && samples.length < 512) samples.push([raw, filtered]);
      const now = performance.now();
      if (now - lastUpdate > 350) { lastUpdate = now; render(); }
    },
    record(action: Action, orb?: number, offset?: number) {
      counts.set(action, (counts.get(action) ?? 0) + 1);
      const detail = orb === undefined ? "" : ` #${orb + 1}${offset === undefined ? "" : " · 偏移 " + offset.toFixed(1) + " px"}`;
      log.unshift(`${((performance.now() - started) / 1000).toFixed(2)}s · ${labels[action]}${detail}`);
      if (log.length > 64) log.pop();
      element("events").replaceChildren(...log.map((message) => {
        const row = document.createElement("li");
        row.textContent = message;
        return row;
      }));
      render();
    },
    finish: render,
  };
}
