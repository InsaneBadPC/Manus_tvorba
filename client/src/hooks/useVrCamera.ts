import { useEffect, useRef } from "react";
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { VR_EYE_OFFSET } from "@/lib/vr-layout";

type DeviceOrientationPermissionEvent = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

export async function requestDeviceOrientationPermission(): Promise<boolean> {
  const api = window.DeviceOrientationEvent as DeviceOrientationPermissionEvent | undefined;
  if (typeof api?.requestPermission !== "function") return true;
  try {
    return (await api.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

function screenAngle() {
  const angle = window.screen?.orientation?.angle;
  return ((angle ?? 0) * Math.PI) / 180;
}

function normalizeAlpha(value: number) {
  return ((value + 540) % 360) - 180;
}

/**
 * CSS3D camera rig. Every panel is a fixed child of the world; only this
 * matrix changes, so head movement can never rotate or translate a panel.
 */
export function useVrCamera(enabled: boolean) {
  const leftWorldRef = useRef<HTMLDivElement>(null);
  const rightWorldRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef(new Quaternion());
  const deviceQuatRef = useRef(new Quaternion());
  const manualQuatRef = useRef(new Quaternion());
  const baseAlphaRef = useRef<number | null>(null);
  const manualYawRef = useRef(0);
  const manualPitchRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      baseAlphaRef.current = null;
      manualYawRef.current = 0;
      manualPitchRef.current = 0;
      manualQuatRef.current.identity();
      return;
    }

    // A fresh VR session starts looking at the front window.
    baseAlphaRef.current = null;
    manualYawRef.current = 0;
    manualPitchRef.current = 0;
    manualQuatRef.current.identity();
    deviceQuatRef.current.identity();
    cameraRef.current.identity();

    const flip = new Matrix4().makeScale(1, -1, 1);
    const camera = new Quaternion();
    const view = new Matrix4();
    const translation = new Matrix4();
    const euler = new Euler();
    const zee = new Vector3(0, 0, 1);
    const q0 = new Quaternion();
    const q1 = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);

    const apply = () => {
      camera.copy(deviceQuatRef.current).multiply(manualQuatRef.current);
      cameraRef.current.copy(camera);
      for (const [element, eyeOffset] of [[leftWorldRef.current, VR_EYE_OFFSET], [rightWorldRef.current, -VR_EYE_OFFSET]] as const) {
        if (!element) continue;
        translation.makeTranslation(eyeOffset, 0, 0);
        view.makeRotationFromQuaternion(camera).invert().multiply(translation);
        // Three uses +Y up; CSS3D uses +Y down.
        view.premultiply(flip).multiply(flip);
        element.style.transform = `matrix3d(${view.elements.map((value) => value.toFixed(6)).join(",")})`;
      }
    };

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.alpha === null || event.beta === null || event.gamma === null) return;
      if (baseAlphaRef.current === null) baseAlphaRef.current = event.alpha;
      const alpha = (normalizeAlpha(event.alpha - baseAlphaRef.current) * Math.PI) / 180;
      const beta = (event.beta * Math.PI) / 180;
      const gamma = (event.gamma * Math.PI) / 180;
      euler.set(beta, alpha, -gamma, "YXZ");
      deviceQuatRef.current.setFromEuler(euler);
      deviceQuatRef.current.multiply(q1);
      deviceQuatRef.current.multiply(q0.setFromAxisAngle(zee, -screenAngle()));
      apply();
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".vr-stage")) return;
      if (target.closest(".panel, button, input, select, textarea, .vr-exit")) return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      event.preventDefault();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      manualYawRef.current -= dx * 0.0032;
      manualPitchRef.current = Math.max(-1.15, Math.min(1.15, manualPitchRef.current - dy * 0.0032));
      euler.set(manualPitchRef.current, manualYawRef.current, 0, "YXZ");
      manualQuatRef.current.setFromEuler(euler);
      apply();
    };
    const onPointerUp = () => { dragging = false; };

    const recenter = () => { baseAlphaRef.current = null; };
    apply();
    window.addEventListener("deviceorientation", onOrientation, true);
    window.addEventListener("orientationchange", recenter);
    window.screen?.orientation?.addEventListener?.("change", recenter);
    window.addEventListener("pointerdown", onPointerDown, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    return () => {
      window.removeEventListener("deviceorientation", onOrientation, true);
      window.removeEventListener("orientationchange", recenter);
      window.screen?.orientation?.removeEventListener?.("change", recenter);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [enabled]);

  return { leftWorldRef, rightWorldRef, cameraRef };
}
