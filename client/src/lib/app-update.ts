export type UpdateInfo = {
  available: boolean;
  build: string;
  run?: string;
  apk: string;
  sha256?: string;
  release?: string;
  reason?: string;
};

export type UpdateManifest = {
  build?: string;
  run?: string;
  apk?: string;
  sha256?: string;
  release?: string;
  manifestSignature?: string;
};

const UPDATE_MANIFEST_URL = "https://github.com/InsaneBadPC/Manus_tvorba/releases/latest/download/latest.json";
const CURRENT_BUILD = import.meta.env.VITE_BUILD_SHA ?? "dev";
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
// Raw Ed25519 public key (32 bytes, base64). Private key lives only in GitHub
// Secrets and signs the release manifest in .github/workflows/build-apk.yml.
const MANIFEST_PUBLIC_KEY = "QAs6vtSbyB/trkr1d9r1JNhfBZ0QWJ9RNdCWb5cSu3U=";

function isValidSha256(value: string | undefined): value is string {
  return typeof value === "string" && SHA256_PATTERN.test(value.trim());
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value.trim());
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

export function manifestPayload(manifest: UpdateManifest): string {
  return [
    "orin-update-v1",
    manifest.build ?? "",
    manifest.run ?? "",
    manifest.apk ?? "",
    manifest.sha256 ?? "",
    manifest.release ?? "",
  ].join("\n");
}

export async function verifyManifestSignature(
  manifest: UpdateManifest,
  publicKeyBase64: string = MANIFEST_PUBLIC_KEY,
): Promise<boolean> {
  if (!manifest.manifestSignature) return false;
  try {
    const publicKey = decodeBase64(publicKeyBase64);
    const signature = decodeBase64(manifest.manifestSignature);
    if (!publicKey || !signature || publicKey.length !== 32 || signature.length !== 64) return false;
    const key = await crypto.subtle.importKey("raw", publicKey, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      signature,
      new TextEncoder().encode(manifestPayload(manifest)),
    );
  } catch {
    return false;
  }
}

type AppUpdatePlugin = {
  fetchManifest?: (args: { url: string }) => Promise<UpdateManifest>;
  downloadAndInstall?: (args: { url: string; sha256?: string }) => Promise<unknown>;
};

type NativeBridge = {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, AppUpdatePlugin>;
};

function bridge(): { native: NativeBridge | undefined; plugin: AppUpdatePlugin | undefined } {
  const native = (globalThis as typeof globalThis & { Capacitor?: NativeBridge }).Capacitor;
  return { native, plugin: native?.Plugins?.AppUpdateBridge };
}

async function readManifest(): Promise<UpdateManifest> {
  const { native, plugin } = bridge();
  // GitHub release assets do not send CORS headers, so a WebView fetch from
  // https://localhost always fails. The native side can read the same URL.
  if (native?.isNativePlatform?.() && plugin?.fetchManifest) {
    return plugin.fetchManifest({ url: UPDATE_MANIFEST_URL });
  }
  const response = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json() as UpdateManifest;
}

export async function checkForUpdate(): Promise<UpdateInfo> {
  try {
    const manifest = await readManifest();
    if (!manifest.build || !manifest.apk) throw new Error("Neplatný update manifest");
    if (!isValidSha256(manifest.sha256)) throw new Error("Update manifest neobsahuje platný SHA-256");
    if (!(await verifyManifestSignature(manifest))) throw new Error("Update manifest má neplatný podpis");
    return {
      available: CURRENT_BUILD !== "dev" && manifest.build !== CURRENT_BUILD,
      build: manifest.build,
      run: manifest.run,
      apk: manifest.apk,
      sha256: manifest.sha256,
      release: manifest.release,
    };
  } catch (error) {
    return {
      available: false,
      build: "",
      apk: "",
      reason: error instanceof Error ? error.message : "Update manifest není dostupný",
    };
  }
}

export async function installUpdate(apkUrl: string, sha256?: string): Promise<{ ok: boolean; reason?: string }> {
  if (!isValidSha256(sha256)) return { ok: false, reason: "Chybí platný SHA-256 APK, aktualizace byla odmítnuta" };
  const { native, plugin } = bridge();
  if (native?.isNativePlatform?.() && plugin?.downloadAndInstall) {
    const result = await plugin.downloadAndInstall({ url: apkUrl, sha256: sha256.trim() });
    const payload = result as { ok?: boolean; reason?: string } | undefined;
    return payload?.ok === false ? { ok: false, reason: payload.reason } : { ok: true };
  }
  window.open(apkUrl, "_blank", "noopener,noreferrer");
  return { ok: false, reason: "V náhledu se APK otevírá v prohlížeči" };
}

export { CURRENT_BUILD, UPDATE_MANIFEST_URL };
