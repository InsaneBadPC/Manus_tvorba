import { afterEach, describe, expect, it } from "vitest";
import { readDeviceStatus } from "./device-status";

describe("readDeviceStatus", () => {
  afterEach(() => {
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
  });

  it("turns native sentinel values into nulls", async () => {
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        DeviceStatusBridge: {
          getStatus: async () => ({
            batteryPercent: -1,
            charging: true,
            signalDbm: -127,
            networkDownlinkMbps: 0,
            cpuCores: 8,
            ramUsedMb: -1,
            ramTotalMb: -1,
          }),
        },
      },
    };

    const status = await readDeviceStatus();
    expect(status).toMatchObject({
      batteryPercent: null,
      charging: true,
      signalDbm: null,
      networkDownlinkMbps: null,
      cpuCores: 8,
      ramUsedMb: null,
      ramTotalMb: null,
      source: "native",
    });
  });

  it("keeps valid native values and clamps RAM used to total", async () => {
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        DeviceStatusBridge: {
          getStatus: async () => ({
            batteryPercent: 73,
            charging: false,
            signalDbm: -58,
            networkDownlinkMbps: 42.5,
            cpuCores: 8,
            ramUsedMb: 9000,
            ramTotalMb: 8192,
          }),
        },
      },
    };

    const status = await readDeviceStatus();
    expect(status).toMatchObject({
      batteryPercent: 73,
      charging: false,
      signalDbm: -58,
      networkDownlinkMbps: 42.5,
      ramUsedMb: 8192,
      ramTotalMb: 8192,
      source: "native",
    });
  });
});
