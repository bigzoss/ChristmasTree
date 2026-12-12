import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { HandTracking, measureHand, trackingTimeoutMs, type HandSample } from "./hand-tracking";
import type { SceneGestureMode } from "./scene-gestures";
import simdLoader from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url";
import simdBinary from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url";
import basicLoader from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url";
import basicBinary from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url";

export class GestureCamera {
  private stream?: MediaStream;
  private tracker?: HandLandmarker;
  private raf = 0;
  private version = 0;
  private lastInference = 0;
  private lastVideoTime = -1;
  private tracking = new HandTracking();

  constructor(
    private video: HTMLVideoElement,
    private onFrame: (sample: HandSample | null) => void,
    private onFailure: () => void,
    private getSceneMode: () => SceneGestureMode,
  ) {}

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("摄像头需要 HTTPS 或 localhost");
    const version = ++this.version;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
      });
      if (version !== this.version) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      this.stream = stream;
      stream.getVideoTracks().forEach((track) => track.addEventListener("ended", () => {
        if (version === this.version) { this.stop(); this.onFailure(); }
      }));
      this.video.srcObject = stream;
      await this.video.play();
      if (version !== this.version) return false;
      const simd = await FilesetResolver.isSimdSupported();
      const tracker = await HandLandmarker.createFromOptions({
        wasmLoaderPath: simd ? simdLoader : basicLoader,
        wasmBinaryPath: simd ? simdBinary : basicBinary,
      }, {
        baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}media/hand_landmarker.task`, delegate: "CPU" },
        runningMode: "VIDEO", numHands: 1, minHandDetectionConfidence: .55,
        minHandPresenceConfidence: .55, minTrackingConfidence: .55,
      });
      if (version !== this.version) {
        tracker.close();
        return false;
      }
      this.tracker = tracker;
      this.lastVideoTime = -1;
      this.lastInference = 0;
      this.raf = requestAnimationFrame(this.run);
      return true;
    } catch (error) {
      if (version !== this.version) return false;
      this.stop();
      throw error;
    }
  }

  stop() {
    this.version++;
    cancelAnimationFrame(this.raf);
    this.tracker?.close();
    this.tracker = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    this.video.pause();
    this.video.srcObject = null;
    this.tracking = new HandTracking();
    this.onFrame(null);
  }

  private run = (time: number) => {
    if (!this.tracker) return;
    this.raf = requestAnimationFrame(this.run);
    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) {
      if (time - this.lastInference >= trackingTimeoutMs && this.tracking.missing(time)) this.onFrame(null);
      return;
    }
    if (time - this.lastInference < 34) return;
    if (time - this.lastInference >= trackingTimeoutMs && this.tracking.missing(time)) this.onFrame(null);
    this.lastInference = time;
    this.lastVideoTime = this.video.currentTime;
    try {
      const { landmarks, worldLandmarks } = this.tracker.detectForVideo(this.video, time);
      const pose = landmarks[0] && measureHand(landmarks[0], worldLandmarks[0], this.video.videoWidth / this.video.videoHeight);
      if (pose) this.onFrame(this.tracking.update(pose, time, this.getSceneMode()));
      else if (this.tracking.missing(time)) this.onFrame(null);
    } catch {
      this.stop();
      this.onFailure();
    }
  };
}
