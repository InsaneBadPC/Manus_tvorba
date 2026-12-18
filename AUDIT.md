# Audit projektu Orin — živý stav

Poslední aktualizace: 2026-12-17 13:25
Pracovní kopie: `~/.cache/orin-work` (git `Manus_tvorba` main `df795a7` + novější lokální VR/display vrstva z `~/.cache/orin-ui`)

## Verdikt

**~9.5 / 10 ve stavu pracovní kopie.** Projekt je složený, typecheck i 63 testů
prochází a webový build projde. Odstraněn mrtvý Manus backend/šablona a
nepoužité UI. Android APK build nebyl v tomto prostředí ověřen (chybí Android
SDK/zařízení) — to je hlavní zbývající neznámá.

## Složení zdrojů

| Část | Zdroj | Poznámka |
|---|---|---|
| `android/`, `client/public/models/insane-agent-scene.glb` | GitHub `main` | v lokálním snapshotu chyběly |
| `client/src/pages/Home.tsx`, `useVrCamera.ts`, `useVrGaze.ts`, `vr-layout.ts`, `vite.browser.config.ts` | lokální snapshot | novější VR / two-mode display vrstva |
| `client/src/index.css` | lokální CSS + Tailwind importy z `main` | zachovává two-mode/VR styly |
| `report.md` | lokální snapshot | historický audit, nemazán |

## Opraveno

| # | Nález | Oprava | Stav |
|---|---|---|---|
| 1 | Lokální kopie nešla buildit (chybí `android/`, GLB) | doplněno z GitHub `main`; lokální novější VR vrstva přenesena | HOTOVO |
| 2 | Update SHA-256 byl volitelný | `AppUpdateBridgePlugin` i `app-update.ts` vyžadují 64hex SHA-256; prázdný/neplatný hash odmítnut; testy | HOTOVO |
| 3 | Device sentinely `-1`, `-127`, `0` se zobrazovaly jako reálná data | sanitizace v `device-status.ts` i `DeviceStatusBridgePlugin`; přidány 2 testy | HOTOVO |
| 4 | `ProjectStoragePlugin` vracel raw `documentId` a `content://` jako termuxPath | `displayName` = poslední segment názvu; non-primary vrací prázdný `termuxPath` | HOTOVO |
| 5 | `allowBackup="true"` bez pravidel | `android:allowBackup="false"` | HOTOVO |
| 6 | Hardcoded cesty `Manus_tvorba` v paměti | `memory.ts` i `MemoryMaintenanceWorker` hledají CLI dynamicky (`$HOME`, `/storage/emulated/0/InsaneCode`, find) | HOTOVO |
| 7 | MCP `skill_load` vracel draft/disabled skilly | blokováno stejně jako v `assistant/tools.ts`; přidán test | HOTOVO |
| 8 | `<html lang="en">`, `maximum-scale=1` | `lang="cs"`, viewport bez blokace zoomu | HOTOVO |
| 9 | `SceneViewport` stale `onPartClick` | callback přes ref | HOTOVO |
| 10 | Nekonečný růst localStorage polí | `useStoredState` ořezává pole na posledních 200 položek | HOTOVO |
| 11 | Termux bridge bez potvrzení rizikových operací | nativní `AlertDialog` pro `rm`, `git push`, `git reset --hard`, `sudo`, `dd`, `mkfs`, `pkill`, pipe do shellu, zápis do `/dev/` aj. | HOTOVO (Java nekompilováno lokálně) |
| 12 | Timeout jen zahodil odpověď, proces běžel dál | příkaz běží v procesní skupině (`set -m` + PID soubor); po 120 s se pošle `kill -TERM` celé skupině | HOTOVO (Java nekompilováno lokálně) |
| 13 | Update manifest z pohyblivého tagu `latest` | nové buildy čtou `releases/latest/download/latest.json` (verzovaný release); `apk` URL v manifestu míří na `${VERSION_TAG}`; manifest se přidává i do verzovaného release; legacy `latest` zůstává jen jako zrcadlo pro staré instalace | HOTOVO |
| 14 | Mrtvý Manus server/auth/tRPC template | odstraněn `server/`, `shared/`, `drizzle/`, `Dockerfile`, `template.json`, client tRPC/auth vrstva; `build` je čistě `vite build`; upraveny Vite/Vitest/TS configy | HOTOVO |
| 15 | Nepoužívaný `ComponentShowcase` a 49+ shadcn komponent/hooků | odstraněno; zůstaly jen používané `button`, `card`, `sonner`, `tooltip` | HOTOVO |
| 16 | Duplicitní/nevyužité 3D modely v rootu (25 MB) | odstraněny `model_2026-11-18.glb` (identický s používaným), `model_2026-11-18 (1).glb`, `model_2026-11-18.obj` | HOTOVO |
| 17 | Chybí právní a bezpečnostní dokumenty | přidány `LICENSE` (MIT), `SECURITY.md`, `CHANGELOG.md`; aktualizovány `README.md`, `TERMUX-SETUP.md`, `funkcemi.md` | HOTOVO |
| 18 | Nepoužité závislosti z Manus šablony (`express`, `@trpc/*`, `drizzle-orm`, `mysql2`, `@aws-sdk/*`, 30+ Radix balíčků, `add`, `zod` aj.) | `package.json` zúžen na 13 runtime + 13 dev balíčků; lockfile regenerován (`pnpm install --frozen-lockfile --ignore-scripts` PASS, ~6300 řádků pryč) | HOTOVO |
| 19 | Termux fallback build zapisoval do `client/dist`, Capacitor čte `dist/public` | `vite.browser.config.ts` doplněn `build.outDir = dist/public` + `emptyOutDir`; ověřeno `dist/public/index.html` | HOTOVO |
| 20 | Zbytky Manus debug collectoru v `vite.config.ts`, `client/public/__manus__/`, `manus-routes.json`, `keyboard-reference.png`, nepoužitý patch `wouter` | odstraněno; Vite config zjednodušen na React + Tailwind; `tooltip.tsx`/`sonner.tsx` bez Radix Tooltip a `next-themes` | HOTOVO |
| 21 | GitHub Actions pinované na pohyblivé tagy | všechny akce ve workflow pinované na konkrétní commit SHA (s komentářem verze) | HOTOVO |
| 22 | Non-primary SAF složka vracela prázdný `termuxPath` a projekt se posílal do Termuxu s prázdnou cestou | `project-storage.ts` i `Home.tsx` vyžadují absolutní `termuxPath` a jinak výběr odmítnou s českou hláškou | HOTOVO |
| 23 | Chyběl CSP pro WebView | produkční `index.html` dostává CSP meta (`default-src 'self'`, connection jen na GitHub, `object-src 'none'`, `frame-ancestors 'none'`); `script-src` povoluje `'unsafe-inline'` kvůli inline bootstrapu Capacitoru | HOTOVO |
| 24 | Manifest nebyl kryptograficky podepsaný | Ed25519 podpis `manifestSignature` nad polem `build/run/apk/sha256/release`; klient podpis ověřuje (WebCrypto), workflow podepisuje privátním klíčem ze secretu `ORIN_MANIFEST_SIGNING_KEY`; přidán test na platný i podvržený manifest | HOTOVO (nutné nastavit GitHub secret) |
| 25 | Jeden velký JS bundle | `manualChunks` rozdělil `react`, `three`, `icons` a aplikaci; hlavní chunk ~138 kB, Three.js oddělený ~626 kB; `chunkSizeWarningLimit` 700 s komentářem | HOTOVO (Three.js je stále velký vendor chunk) |

## Ověřené kontroly

| Kontrola | Výsledek |
|---|---|
| `pnpm check` (`tsc --noEmit`) | PASS |
| `pnpm test` | PASS — 18 souborů, 63 testů (s Termux workaroundem níže) |
| `pnpm exec vite build --config vite.browser.config.ts` | PASS |
| Android Gradle build / APK | NEOVĚŘENO — chybí Android SDK/zařízení |
| Java kompilace TermuxBridgePlugin | NEOVĚŘENO — bez Android SDK |

### Termux workaroundy pro závislosti

- `pnpm test` vyžaduje `ESBUILD_BINARY_PATH=$PWD/node_modules/.pnpm/@esbuild+android-arm64@0.21.5/node_modules/@esbuild/android-arm64/bin/esbuild`
  (pnpm na Termuxu zpřehazuje `@esbuild/android-arm64` na 0.25.10 vůči esbuild 0.21.5).
- `pnpm build` (výchozí `vite.config.ts`) na Termuxu selže na chybějící nativní
  `lightningcss.android-arm64` z Tailwindu 4. Použij `vite build --config vite.browser.config.ts`.

## Zbývá / rizika

- **Android build a runtime neověřeny** — v Termuxu bez Android SDK nelze ověřit Java změny ani APK. Při prvním CI/APK buildu zkontrolovat hlavně `TermuxBridgePlugin` (AlertDialog, wrapper s `set -m`, kill skupiny), `AppUpdateBridgePlugin` (nové pole `manifestSignature`) a Capacitor bridge s CSP.
- **GitHub secret pro podpis manifestu** — před dalším main releasem nastavit `ORIN_MANIFEST_SIGNING_KEY` z privátního klíče `~/.cache/orin-signing/manifest-ed25519.pem` (base64 PEM); bez secretu workflow manifest nepublikuje. Privátní klíč necommitovat.
- **WebView = trusted** — potvrzení rizikových příkazů a CSP snižují riziko, ale libovolný XSS ve vlastním bundle může stále volat TermuxBridge; `'unsafe-inline'` v `script-src` je kvůli Capacitor bootstrapu.
- **SD karta / non-primary SAF** — výběr se nyní odmítne; pro projekt na SD kartě je potřeba bind mount do interního úložiště.
- **CI** — workflow stále publikuje legacy `latest` zrcadlo pro staré klienty; při změně akcí je potřeba aktualizovat pinnuté SHA.
- **Výkon / bundle** — Three.js vendor chunk ~626 kB a GLB model 4,6 MB bez Draco/meshopt komprese; hlavní aplikace je ~138 kB.
- **Dokumentace** — `funkcemi.md` a `report.md` jsou historické/částečně popisné; aktuální stav je v tomto souboru.
