import { measure } from "./fit";
let detector;
async function create() {
  const { PoseLandmarker, FilesetResolver } = await import(
    /* webpackIgnore: true */ "/vision-0.10.32/vision_bundle.mjs"
  );
  const files = await FilesetResolver.forVisionTasks("/vision-0.10.32/wasm");
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/models/pose-lite.task", delegate: "CPU" },
    runningMode: "IMAGE",
  });
}
export async function detect(img) {
  detector ||= create().catch((error) => {
    detector = null;
    throw error;
  });
  const pose = await detector;
  return measure(
    pose.detect(img).landmarks[0],
    img.naturalWidth / img.naturalHeight,
  );
}
