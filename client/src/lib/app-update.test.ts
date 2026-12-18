import { afterEach, describe, expect, it, vi } from "vitest";
import { checkForUpdate, installUpdate, UPDATE_MANIFEST_URL } from "./app-update";

const VALID_SHA = "a".repeat(64);

afterEach(() => vi.unstubAllGlobals());

describe("app update", () => {
  it("uses the latest published release instead of the mutable latest tag", () => {
    expect(UPDATE_MANIFEST_URL).toBe(
      "https://github.com/InsaneBadPC/Manus_tvorba/releases/latest/download/latest.json",
    );
    expect(UPDATE_MANIFEST_URL).not.toContain("/releases/download/latest/");
  });

  it("rejects a manifest without a valid SHA-256", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ build: "abc123", apk: "https://example.test/orin.apk" }), { status: 200 }),
    ));
    const info = await checkForUpdate();
    expect(info.available).toBe(false);
    expect(info.reason).toContain("SHA-256");
  });

  const signedManifest = {
    build: "abc123",
    run: "42",
    apk: "https://github.com/InsaneBadPC/Manus_tvorba/releases/download/v1.0.7/orin.apk",
    sha256: VALID_SHA,
    release: "https://github.com/InsaneBadPC/Manus_tvorba/releases/tag/v1.0.7",
    manifestSignature: "kF8+whFhMlZHiCjNXWg5lsYRACHSFZZyPcW8ehBUS3GogqZ/aM1+nMNtnNATOzrXw3gNAFDxMLpVD1cPHJYZDg==",
  };

  it("accepts a manifest with a valid SHA-256 and Ed25519 signature", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify(signedManifest), { status: 200 }),
    ));
    const info = await checkForUpdate();
    expect(info.reason).toBeUndefined();
    expect(info.build).toBe("abc123");
    expect(info.sha256).toBe(VALID_SHA);
  });

  it("rejects a manifest with a missing or tampered signature", async () => {
    const { manifestSignature: _signature, ...unsigned } = signedManifest;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify(unsigned), { status: 200 }),
    ));
    expect((await checkForUpdate()).reason).toContain("podpis");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ...signedManifest, sha256: "b".repeat(64) }), { status: 200 }),
    ));
    expect((await checkForUpdate()).reason).toContain("podpis");
  });

  it("refuses to install an update without a valid SHA-256", async () => {
    const result = await installUpdate("https://example.test/orin.apk", "");
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("SHA-256");
  });
});
