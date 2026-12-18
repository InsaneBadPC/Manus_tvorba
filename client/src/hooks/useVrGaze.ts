import { useEffect, useRef, type RefObject } from "react";
import { Quaternion, Vector3 } from "three";
import { VR_EYE_OFFSET, VR_PANEL_IDS, vrPlacement } from "@/lib/vr-layout";

const DWELL_MS = 1200;

/**
 * Cardboard-style gaze selection. The centre ray is intersected with the fixed
 * panel planes; after 1.2 s on the same panel the panel is selected. No DOM
 * hit-testing is used because CSS3D hit areas are unreliable in Android WebView.
 */
export function useVrGaze(enabled: boolean, cameraRef: RefObject<Quaternion>) {
  const leftReticleRef = useRef<HTMLDivElement>(null);
  const rightReticleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;

    let target: HTMLElement | null = null;
    let started = 0;
    let clicked: HTMLElement | null = null;
    let frame = 0;

    const origin = new Vector3(-VR_EYE_OFFSET, 0, 0);
    const direction = new Vector3();
    const center = new Vector3();
    const normal = new Vector3();
    const right = new Vector3();
    const point = new Vector3();
    const toCenter = new Vector3();

    const paint = (progress: number, active: boolean) => {
      for (const element of [leftReticleRef.current, rightReticleRef.current]) {
        if (!element) continue;
        element.style.setProperty("--dwell", progress.toFixed(3));
        element.dataset.active = active ? "true" : "false";
      }
    };

    const raycastPanel = (): HTMLElement | null => {
      const camera = cameraRef.current;
      if (!camera) return null;
      direction.set(0, 0, -1).applyQuaternion(camera);
      let bestId: string | null = null;
      let bestDistance = Infinity;

      for (const id of VR_PANEL_IDS) {
        const placement = vrPlacement(id);
        const radians = (placement.angle * Math.PI) / 180;
        center.set(placement.x, placement.y, placement.z);
        normal.set(-Math.sin(radians), 0, Math.cos(radians));
        const denominator = direction.dot(normal);
        if (denominator >= -0.0001) continue;
        const distance = toCenter.copy(center).sub(origin).dot(normal) / denominator;
        if (distance <= 0 || distance >= bestDistance) continue;
        point.copy(origin).addScaledVector(direction, distance);
        right.set(Math.cos(radians), 0, Math.sin(radians));
        const localX = toCenter.copy(point).sub(center).dot(right);
        const localY = point.y - center.y;
        if (Math.abs(localX) <= placement.width / 2 && Math.abs(localY) <= placement.height / 2) {
          bestId = id;
          bestDistance = distance;
        }
      }
      return bestId ? document.getElementById(bestId) : null;
    };

    const tick = () => {
      const next = raycastPanel();
      if (next !== target) {
        target?.removeAttribute("data-gaze");
        target = next;
        started = performance.now();
        clicked = null;
        target?.setAttribute("data-gaze", "true");
      }

      if (!target) {
        paint(0, false);
      } else {
        const progress = Math.min(1, (performance.now() - started) / DWELL_MS);
        paint(progress, true);
        if (progress >= 1 && clicked !== target) {
          clicked = target;
          target.click();
          started = performance.now();
        }
      }
      frame = window.setTimeout(tick, 70);
    };

    tick();
    return () => {
      window.clearTimeout(frame);
      target?.removeAttribute("data-gaze");
      paint(0, false);
    };
  }, [cameraRef, enabled]);

  return { leftReticleRef, rightReticleRef };
}
