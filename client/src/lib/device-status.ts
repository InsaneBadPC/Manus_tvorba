export type DeviceStatus = {
  batteryPercent: number | null;
  charging: boolean | null;
  signalDbm: number | null;
  networkDownlinkMbps: number | null;
  cpuCores: number | null;
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  source: "native" | "browser" | "unavailable";
};

type DeviceStatusPlugin = { getStatus?: () => Promise<Partial<DeviceStatus>> };
type NavigatorWithDeviceApis = Navigator & {
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
  connection?: { downlink?: number };
  deviceMemory?: number;
};

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function percent(value: unknown): number | null {
  const number = finite(value);
  if (number === null) return null;
  const rounded = Math.round(number);
  return rounded < 0 || rounded > 100 ? null : rounded;
}

function signal(value: unknown): number | null {
  const number = finite(value);
  // -127 is the Android "unknown RSSI" sentinel; 0 and positive values are invalid too.
  if (number === null || number >= 0 || number <= -120) return null;
  return Math.round(number);
}

function positive(value: unknown): number | null {
  const number = finite(value);
  return number !== null && number > 0 ? number : null;
}

function cores(value: unknown): number | null {
  const number = positive(value);
  return number === null ? null : Math.round(number);
}

function normalize(raw: Partial<DeviceStatus>, source: DeviceStatus["source"]): DeviceStatus {
  const total = positive(raw.ramTotalMb);
  const used = finite(raw.ramUsedMb);
  const validRam = total !== null && used !== null && used >= 0;
  return {
    batteryPercent: percent(raw.batteryPercent),
    charging: typeof raw.charging === "boolean" ? raw.charging : null,
    signalDbm: signal(raw.signalDbm),
    networkDownlinkMbps: positive(raw.networkDownlinkMbps),
    cpuCores: cores(raw.cpuCores),
    ramUsedMb: validRam ? Math.min(Math.round(used), Math.round(total)) : null,
    ramTotalMb: validRam ? Math.round(total) : null,
    source,
  };
}

const EMPTY: DeviceStatus = {
  batteryPercent: null,
  charging: null,
  signalDbm: null,
  networkDownlinkMbps: null,
  cpuCores: null,
  ramUsedMb: null,
  ramTotalMb: null,
  source: "unavailable",
};

export async function readDeviceStatus(): Promise<DeviceStatus> {
  const root = globalThis as typeof globalThis & {
    Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, DeviceStatusPlugin> };
  };
  const native = root.Capacitor;
  const plugin = native?.Plugins?.DeviceStatusBridge;
  if (native?.isNativePlatform?.() && plugin?.getStatus) {
    try { return normalize(await plugin.getStatus(), "native"); } catch { /* fall through */ }
  }

  const browser = navigator as NavigatorWithDeviceApis;
  try {
    const battery = await browser.getBattery?.();
    const connection = browser.connection;
    const result: DeviceStatus = {
      batteryPercent: battery ? Math.round(battery.level * 100) : null,
      charging: battery?.charging ?? null,
      signalDbm: null,
      networkDownlinkMbps: typeof connection?.downlink === "number" ? connection.downlink : null,
      cpuCores: navigator.hardwareConcurrency ?? null,
      ramUsedMb: null,
      ramTotalMb: browser.deviceMemory ? Math.round(browser.deviceMemory * 1024) : null,
      source: battery || connection || navigator.hardwareConcurrency ? "browser" : "unavailable",
    };
    return normalize(result, result.source);
  } catch {
    return { ...EMPTY };
  }
}
