export const VR_PANEL_IDS = ["W01", "W02", "W03", "W04", "W05", "W06", "W07", "W08", "W09", "W10", "W11", "W12"] as const;

// The cards form a curved wall around the viewer. Units are CSS pixels; the
// radius is roughly 1.8 m at a typical phone scale. The eye offset below is
// half of a 63 mm IPD projected into the same units.
export const VR_RADIUS = 2000;
export const VR_ANGLE_STEP = 12;
export const VR_CARD_WIDTH = 440;
export const VR_CARD_HEIGHT = 360;
export const VR_EYE_OFFSET = 35;

export type VrPlacement = {
  id: string;
  angle: number;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
};

export function vrPlacement(id: string): VrPlacement {
  const index = Math.max(0, VR_PANEL_IDS.indexOf(id as (typeof VR_PANEL_IDS)[number]));
  const angle = index * VR_ANGLE_STEP;
  const radians = (angle * Math.PI) / 180;
  return {
    id,
    angle,
    x: Math.sin(radians) * VR_RADIUS,
    y: ((index % 3) - 1) * 70,
    z: -Math.cos(radians) * VR_RADIUS,
    width: VR_CARD_WIDTH,
    height: VR_CARD_HEIGHT,
  };
}
