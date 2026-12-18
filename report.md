# Audit repozitáře `insanebadpc/manus_tvorba`

**Datum auditu:** 19. 11. 2026
**Auditovaný commit:** `54f38de` — „Add project workspaces backed by shared device folders“ (main)
**Rozsah:** 204 sledovaných souborů, 22 commitů, 30,6 MB obsahu
**Typ auditu:** statická analýza kódu, konfigurace, historie Gitu, dokumentace + spustitelné kontroly (typecheck, testy)

---

## 1. Verdikt

**Nepoužitelné v aktuálním stavu.** Projekt je ambiciózní Android/WebView aplikace pro ovládání AI agentů přes Termux, ale na HEAD commitu jsou rozbité dvě zásadní vrstvy:

1. **Prezentační vrstva** — z `index.css` bylo při jednom z commitů smazáno ~320 řádků stylů a už se nevrátily. Chybí import Tailwindu i kořenové proměnné, takže aplikace nemá layout ani vzhled (web i APK).
2. **Datová vrstva mostu do Termuxu** — dva `split()` používají escapovaný literál `"\\n"` / `"\\t"` místo skutečného newline/tabu. Detekce agentů i seznam souborů proto vrací prázdné výsledky.

Nad tím stojí **bezpečnostní dluh**: most do Termuxu spouští libovolný shell příkaz z WebView bez allowlistu, potvrzení, timeoutu či limitu výstupu, a veřejně se distribuuje **debug APK** s automatickou aktualizací, která navíc kvůli CORS vůbec nefunguje a stažený APK nijak neověřuje.

**Celkové hodnocení: 2,6 / 10** (vážený průměr, viz scorecard).

Co je naopak dobré: koncept je srozumitelný, TypeScript prochází, základní testy procházejí a některé detaily (shell quoting, persistable URI grant, `cleartext: false`, OAuth state) jsou udělané správně.

---

## 2. Rozsah a metodika

### Co bylo uděláno
- Klon repozitáře do pracovní složky, kontrola historie a velikosti objektů.
- Čtení celé klientské logiky (`client/src/**`), Android mostů (`android/app/src/main/java/**`), serveru (`server/**`), konfigurace (Vite, Vitest, TS, Gradle, Capacitor, CI, Docker).
- Porovnání dokumentace (`README.md`, `funkcemi.md`, `real-funkce-todo.md`, `ID-MAP.md`, `TERMUX-SETUP.md`, `plan.md`) se skutečným kódem.
- Spuštění `pnpm check` (tsc) a testů ve funkční kopii mimo exFAT.
- Kontrola distribučního řetězce: stažení `latest.json` z GitHub Releases a analýza HTTP hlaviček.

### Co součástí nebylo
- Runtime test na fyzickém Android zařízení (v prostředí není Android SDK ani zařízení).
- Vizuální kontrola v prohlížeči (Chrome není k dispozici).
- Produkční build webu (viz limity v příloze).
- Dynamická bezpečnostní analýza (fuzzing, pentest mostů).

### Hodnocené oblasti
Kvalita kódu, funkčnost, bezpečnost, výkon, testy, dokumentace, build/CI, hygiena repozitáře, přístupnost.

---

## 3. Přehled projektu

| Vrstva | Technologie | Stav |
|---|---|---|
| Frontend | React 19, Vite 7, TypeScript, Tailwind CSS 4, shadcn/ui, Three.js | Funkční logika, rozbité styly |
| Android | Capacitor 8, 4 vlastní Java pluginy, Termux `RUN_COMMAND` | Funguje jen částečně |
| Backend | Express + tRPC + Drizzle/MySQL + OAuth + S3/LLM helpery | Mrtvý template, aplikace ho nepoužívá |
| Build | pnpm, Gradle, GitHub Actions | Buildí se, ale nezdravě |
| Testy | Vitest + Testing Library | 2 soubory, 6 testů, nekryjí logiku |
| Distribuce | GitHub Releases, tag `latest`, debug APK | Rizikové |

**Klíčová architektonická poznámka:** aplikace je v podstatě jedna 362řádková stránka `client/src/pages/Home.tsx`, která obsahuje veškerou logiku, stav i UI. Serverová část je pozůstatek šablony a v produkčním běhu se nepoužívá (klientský `main.tsx` sice inicializuje tRPC provider, ale žádná stránka data nenačítá).

---

## 4. Scorecard

| Oblast | Skóre | Odůvodnění |
|---|---:|---|
| Funkčnost | 2/10 | Agenti „offline“, prázdný seznam souborů, diff se nezobrazí, navigace nepřepíná |
| UI / UX | 1/10 | Chybí prakticky všechny styly, aplikace je neformátovaný text |
| Bezpečnost | 2/10 | Neomezené spouštění příkazů, neověřené aktualizace, `allowBackup` |
| Kvalita kódu | 4/10 | TypeScript OK, ale monolit, duplicity, mrtvý kód, falešné akce |
| Testy | 2/10 | 6 testů, žádné pro terminál, bridge, update, projekty |
| Dokumentace | 2/10 | Rozsáhlá, ale popisuje funkce, které v kódu nejsou |
| Build / CI | 4/10 | CI buildí, ale nespouští testy, publikuje debug a nepinnuté akce |
| Hygiena repozitáře | 4/10 | 96 % velikosti tvoří 4 mediální soubory, chybí LICENSE |
| **Celkem** | **2,6/10** | **Nepoužitelné bez oprav P0** |

---

## 5. Nálezy P0 — blokující

### P0-1: Styly byly smazány a nikdy obnoveny

**Důkaz:** `client/src/index.css` má na HEAD pouze **31 řádků**. V commitu `7fe940c` měl **323 řádků**, v `f328866` byl zredukován na **2 řádky** a od té doby se pouze drobně doplňoval (11 → 19 → 31).

**Co chybí:**
- `@import "tailwindcss";` — Tailwind se vůbec nenačte.
- `:root` blok s shadcn proměnnými (`--background`, `--foreground`, `--primary`, `--radius`…), které `components.json` a komponenty očekávají.
- Layout třídy `.app-shell`, `.normal-stage`, `.scene-main`, `.split-grid`, `.panel`, `.bottom-nav`, `.terminal-*`, `.vr-*`.
- Resety, font, safe-area insety, responzivita.

**Dopad:** z 118 tříd použitých v JSX jich přibližně 103 nemá v CSS žádnou definici. Aplikace se vykreslí jako neformátovaný sled textu a tlačítek; 3D scéna dostane nulové/automatické rozměry. Týká se to webu i APK, protože Capacitor servíruje stejný build.

**Oprava:** obnovit `client/src/index.css` z commitu `7fe940c` (nebo z něj vzít chybějící bloky) a doplnit `@import "tailwindcss";` + `:root` proměnné. Ověřit, že všechny třídy z `Home.tsx` mají definici.

---

### P0-2: Escapované `split("\\n")` rozbíjí agenty i soubory

**Důkaz:** `client/src/pages/Home.tsx:127`

```ts
result.stdout.split("\\n").forEach(line => { const [cli, status] = line.split("\\t"); ... });
```

a `client/src/pages/Home.tsx:261`

```ts
const files = result.stdout.split("\\n").map(line => { const [size, ...parts] = line.split("\\t"); ... });
```

V TypeScriptu/JavaScriptu je `"\\n"` **dva znaky**: zpětné lomítko a `n` (kódy 92, 110), nikoli newline (10). Totéž `"\\t"`. Výstup shellu se tedy nikdy nerozseká na řádky.

**Dopad:**
- Detekce agentů (`agentAvailability`) zůstane prázdná → všichni agenti se zobrazují jako „offline“, přestože CLI mohou být nainstalované.
- Načtení souborů projektu (`loadWorkspaceFiles`) vrátí prázdný seznam → W07/B14 nefunguje.
- Naproti tomu sessions na jiných místech používají správné `"\n"`, takže chování je nekonzistentní a bug se snadno přehlédne.

**Oprava:** `split("\n")` a `split("\t")` (jeden zpětný snapshot), ideálně vše sjednotit do jednoho parseru a pokrýt testem s reálným výstupem.

---

### P0-3: Termux bridge = neomezené vzdálené spuštění příkazů

**Důkaz:**
- `client/src/lib/termux.ts:14` — komentář doslova říká: *„native plugin must validate an allowlist, pass command through RUN_COMMAND, capture stdout/stderr and return a bounded result.“* Implementace nic z toho nedělá, pouze volá `plugin.runCommand({ command, cwd })`.
- `android/.../TermuxBridgePlugin.java:26` — `runCommand` přijme libovolný řetězec z WebView a předá ho Termuxu.
- `TermuxBridgePlugin.java:40` — `call.setKeepAlive(true)` bez timeoutu.
- `TermuxBridgePlugin.java:55` — `PendingIntent.FLAG_MUTABLE` na Androidu 12+.
- Bez kontroly `com.termux.permission.RUN_COMMAND`, bez limitu délky příkazu, bez limitu výstupu, bez potvrzení uživatele.

**Dopad:** jakékoli XSS nebo podvržená zpráva v obsahu, který se dostane do WebView, znamená RCE se právy Termuxu (přístup k souborům, sítí, SSH klíčům). Aplikace přitom zobrazuje výstupy cizích nástrojů a stahuje model/update z internetu.

**Oprava:** allowlist příkazů (nebo alespoň prefixů) na nativní straně, explicitní potvrzení pro nové příkazy, timeout, maximální velikost výstupu, `FLAG_IMMUTABLE` tam, kde to jde, a kontrola oprávnění před spuštěním.

---

### P0-4: Veřejná distribuce debug APK + neověřená automatická aktualizace

**Důkaz:**
- `.github/workflows/build-apk.yml:55` — buildí se `assembleDebug`, nikoli release.
- `build-apk.yml:88–100` — každý push na `main` přepíše movitý tag/release `latest`.
- `client/src/lib/app-update.ts` — `CURRENT_BUILD !== manifest.build` stačí k nabídce „aktualizace“; neexistuje hash, podpis ani kontrola `versionCode`.
- `AppUpdateBridgePlugin.java` — povolí pouze URL s prefixem `https://github.com/`, sleduje redirecty, stažený APK nijak neověří.
- `AndroidManifest.xml:5` — `REQUEST_INSTALL_PACKAGES`.
- `build.gradle` — `versionCode 1`, `versionName "1.0"` konstantní.

**Dopad:** kdokoli s push právem (nebo kompromitovaný účet/akce) dokáže podstrčit APK, které si uživatel nainstaluje. Chybí jakákoli integrita. Debug build navíc není optimalizovaný a jeho podpis se mezi běhy CI může lišit, což může způsobit `INSTALL_FAILED_UPDATE_INCOMPATIBLE`.

**Oprava:** podepsaný release build, fixní `versionCode` rostoucí s buildem, hash (SHA-256) v manifestu a jeho ověření před instalací, ideálně podpisový certifikát; neměnitelný tag nebo verze v URL.

---

## 6. Nálezy P1 — vysoká priorita

### P1-1: Automatická aktualizace kvůli CORS nefunguje a manifest je zastaralý

**Důkaz (měřeno):**
```
GET https://github.com/InsaneBadPC/Manus_tvorba/releases/download/latest/latest.json
→ 302 na release-assets.githubusercontent.com
→ 200, content-type: application/octet-stream
   bez hlavičky Access-Control-Allow-Origin
```
WebView běží na origin `https://localhost` (Capacitor), takže cross-origin `fetch` na GitHub asset skončí chybou. `checkForUpdate()` tuto chybu spolkne a vrátí `available: false` s `reason` — uživatel se o aktualizaci nikdy nedozví. (Závěr z HTTP hlaviček; na zařízení doporučuji potvrdit.)

Navíc stažený `latest.json` obsahuje:
```json
{ "build": "f42ebb5…", "run": "17", "apk": ".../insane-ai-agent-vr.apk" }
```
zatímco HEAD je `54f38de`. **Publikované APK je o 3 commity starší než kód** a `run 17` vs. 22 commitů naznačuje, že novější buildy se nepublikují (workflow runs se kvůli rate limitu GitHub API nepodařilo ověřit).

**Oprava:** manifest stahovat nativně (Java `HttpURLConnection`) nebo přes vlastní proxy s CORS; kontrolovat hash; publikovat jen z tagu; ověřit, proč se novější commity nepublikují.

### P1-2: Nekonzistentní výběr agenta

- `Home.tsx:135` používá `agents[activeAgent]` (globální pole), zatímco zbytek UI pracuje s `visibleAgents` (filtrované podle projektu).
- `Home.tsx:144` — `visibleAgents` může být kratší než `activeAgent`, takže index ukazuje na špatného/neexistujícího agenta.
- B07 „vybrat agenta“ je ve skutečnosti no-op (jen znovu nastaví stejný index).
- B08–B10 používají dynamicky generované identifikátory, které nejsou stabilní napříč renderem.

**Dopad:** odeslání zprávy může jít jinému agentovi, než je zobrazený; při změně projektu se výběr rozpadne.

### P1-3: Navigace a tlačítka, která nic nedělají

- `Home.tsx:355` — všech 6 položek bottom nav pouze volá `setSelectedNav(...)`. Nic nepřepíná obsah, neotevírá panel, nescrolluje.
- `Home.tsx:344–355` — řada akcí je pouze kosmetická: B32 „help“ jen vyplní input, B31 „clear“ jen vymaže lokální pole, B33 „Scéna“ jen nastaví fokus.
- C08 přepínač shellu mění pouze popisek (`shell` se používá jen v promptu a logu), příkazy reálně běží pořád stejně.
- B30/B37 apod. mají v `ID-MAP.md` jiný význam, než jaký mají v kódu.

**Dopad:** uživatel kliká na ovládací prvky bez efektu; dokumentace a realita se rozcházejí.

### P1-4: W08 „CODE DIFF“ nikdy nezobrazí diff

`Home.tsx:348` hledá ve `runtimeEvents` událost obsahující `"Git:"`, ale tlačítko „Načíst diff“ (B37) volá `runWorkspaceCommand("Diff", "git diff --stat")`, což vytvoří událost `"Diff: …"`. W08 tedy vždy zobrazí placeholder „Klikni na Git…“ a skutečný diff se nikde nezobrazí. Navíc `git diff --stat` není diff, ale statistika.

### P1-5: VR režim — duplicitní DOM ID, 4 WebGL kontexty, opakované načítání modelu

- `Home.tsx:359–360` — `dashboardSurface()` se renderuje pro levé oko, pravé oko i normal režim; ID z `idProps()` se opakují. `id` jsou duplicitní, dokud se nezmění `vrMode`; efekt, který je měl opravit, je závislý na `vrMode`, takže při prvním renderu neproběhne.
- V normálním režimu se `SceneViewport` montuje jednou, ve VR dvakrát (levé + pravé oko), ale při přepínání se kontexty nevrací spolehlivě.
- `SceneViewport.tsx` načítá `/models/insane-agent-scene.glb` (4,6 MB) pro každou instanci; při VR režimu tedy 2–4 načtení a 2–4 WebGL kontexty.
- Cleanup v efektu nedisponuje textury; `useEffect` závisí na `[eye]`, takže změna `eye` vytvoří další renderer bez úklidu toho předchozího.

**Dopad:** vysoká spotřeba GPU/paměti, padání na slabších zařízeních, neplatné HTML (duplicitní ID) a rozbité cílení akcí.

### P1-6: SAF / SD karta vrací `content://` místo cesty

`ProjectStoragePlugin.java`:
- `displayName` je nastaven na `documentId`, takže uživatel vidí technický identifikátor místo názvu složky.
- Pro non-primary storage vrací `content://` URI jako „cestu“, kterou Termux nedokáže použít. Projekt na SD kartě tedy nelze otevřít.
- Picker je dostupný jen v APK (`project-storage.ts`), web nemá fallback.

### P1-7: Sentinely zařízení a deprecated API

`DeviceStatusBridgePlugin.java` vrací `-1` pro neznámou RAM, `-127` pro nezjištěný RSSI a `0` pro některé hodnoty. UI tyto sentinely nezachytí a může zobrazit zápornou/nesmyslnou hodnotu. Používá se deprecated `WifiInfo.getConnectionInfo()`. Přitom `cpuCores` je k dispozici, ale CPU vytížení se nikdy neměří, GPU také ne.

### P1-8: Nulové pokrytí klientské logiky, CI testy nespouští

- Testy: 2 soubory / 6 testů, žádný pro `termux.ts`, `project-storage.ts`, `app-update.ts`, parsování výstupů, výběr agenta.
- `.github/workflows/build-apk.yml` spouští `pnpm check && pnpm build`, ale **ne `pnpm test`**.
- Výchozí `vitest run` navíc v tomto prostředí padá na EPIPE (tinypool forks); prochází jen `--pool=threads --poolOptions.threads.singleThread`.

---

## 7. Nálezy P2 — střední priorita

1. **Projekty nelze mazat ani přejmenovat.** Chybí delete/rename; projekt lze pouze vytvořit a otevřít.
2. **Perzistence projektů jen v `localStorage`.** Po reinstalaci/vyčištění dat jsou projekty pryč, přestože soubory na disku zůstávají. `project.json` v `.agentvr` se zapisuje, ale při startu se nečte.
3. **Sessions se skenují v celém projektu** (`find` vzor `*session*`), ne v domovském adresáři; `sessionCount` se inicializuje na 0 a nikdy neaktualizuje při vytvoření relace. UI může hlásit „0 aktivních relací“ i když existují.
4. **Falešná tlačítka B30/B32/B33** a podobné — viz P1-3.
5. **Metriky CPU/GPU nejsou implementované**, zobrazují N/A; „busy“ stav agenta se nikdy nenastaví.
6. **Mrtvý serverový template.** tRPC routery, OAuth, MySQL/Drizzle, S3 a LLM helpery se nepoužívají. `/api/oauth/callback` je vystavený, ale bez přihlašovací stránky. Při absenci DB env proměnných by login skončil 500.
7. **`ComponentShowcase.tsx` (1 437 řádků) je mrtvý kód**, stejně jako nepoužité importy (`Cpu`, `MoreHorizontal`, `Paperclip`, `Trash2`, `Wifi`).
8. **50MB JSON limit** v Expressu bez potřeby — zbytečná DoS plocha.
9. **Dockerfile běží jako root**, bez healthchecku, `COPY . .` vtahuje i zbytečné soubory.
10. **`allowBackup="true"` bez backup pravidel** — zálohy mohou obsahovat WebView data, historii terminálu a persistované URI.
11. **Přístupnost:** `maximum-scale=1` blokuje zoom, `<html lang="en">` u české aplikace, `aria-hidden="true"` na interaktivní 3D scéně, žádná klávesová obsluha canvasu, chybí focus styly.
12. **CI:** akce nejsou pinnuté na SHA, `contents: write` na každý push, žádná konfigurace podpisu, žádný `pnpm test`, žádná kontrola velikosti artefaktů.
13. **Repozitář:** 29,4 z 30,6 MB tvoří 4 mediální soubory (3× GLB ~4,6 MB, 1× OBJ 15,6 MB), bez Git LFS. Jeden GLB je zbytečná duplikace. Chybí `LICENSE`, přestože `package.json` uvádí MIT.
14. **Dokumentace popisuje neexistující funkce:** `funkcemi.md` tvrdí „39/39 OK“, `TERMUX-SETUP.md` slibuje allowlist a limit výstupu, `real-funkce-todo.md` označuje hotové věci, které hotové nejsou.

---

## 8. Nálezy P3 — nízká priorita

- Pevně zadaný čas „12:00“ a zpráva „Systém je připravený“ i ve webovém preview.
- `C40`/`C41` a `B41+` nejsou v `ID-MAP.md`; mapování ID je neúplné.
- `model_2026-11-18 (1).glb` je jiný soubor než používaný model a nikde se nenačítá.
- Chybí `CHANGELOG.md`, `SECURITY.md`, šablona issue/PR.
- Několik dlouhých řádků v `Home.tsx` (celé panely na jednom řádku) ztěžuje review a diff.
- Chybí caching/compression hlavičky pro statické soubory.

---

## 9. Funkční matice

| Funkce dle dokumentace | Realita v kódu | Stav |
|---|---|---|
| Detekce nainstalovaných AI agentů | `split("\\n")` → vždy prázdné | ❌ |
| Odeslání zprávy agentovi | Funguje, pokud je agent vybrán; výběr je nekonzistentní | ⚠️ |
| Paralelní task pro více agentů | Funguje, ale pouze pro „available“ agenty, kteří nikdy nejsou available | ❌ |
| Seznam souborů projektu | `split("\\n")` → prázdný | ❌ |
| Náhled souboru | Funguje (sed), bez limitu velikosti/typu | ⚠️ |
| Git status | Funguje, výstup jde do runtime eventů | ✅ |
| Git diff v panelu W08 | Hledá „Git:“, dostane „Diff:“ | ❌ |
| Terminál | Funguje, ale bez timeoutu/limitu a s falešným přepínačem shellu | ⚠️ |
| Sessions | Vytvoření ano, načtení ano, počítadlo ne | ⚠️ |
| Výběr projektu (SAF) | Funguje pro primární úložiště; SD karta ne | ⚠️ |
| Projekt na SD kartě | Vrací `content://` | ❌ |
| 3D scéna | Načte GLB, ale bez stylů a s úniky kontextů | ⚠️ |
| VR stereo režim | Duplicitní ID, 2–4 kontexty | ❌ |
| Hlasové ovládání | Používá SpeechRecognition, chyby zobrazuje | ✅ |
| Metriky zařízení | RAM ano, CPU/GPU ne, sentinely | ⚠️ |
| Auto-update | CORS blokuje kontrolu | ❌ |
| Instalace update | Stáhne a spustí installer, bez verifikace | ⚠️ |
| Navigace | Mění jen `selectedNav` | ❌ |
| Vytvoření projektu | Funguje, ale pouze v paměti + localStorage | ⚠️ |
| Smazání/přejmenování projektu | Neexistuje | ❌ |
| Backend API | Mrtvý template | — |

Legenda: ✅ funguje · ⚠️ funguje částečně / s rizikem · ❌ nefunguje

---

## 10. Bezpečnost — souhrn

| Riziko | Závažnost | Kde |
|---|---|---|
| RCE přes Termux bridge bez allowlistu/timeoutu | Kritická | `termux.ts`, `TermuxBridgePlugin.java` |
| Neověřený APK z movitého `latest` tagu | Kritická | `app-update.ts`, `AppUpdateBridgePlugin.java` |
| Debug podpis veřejně distribuovaného APK | Vysoká | CI, `build.gradle` |
| `REQUEST_INSTALL_PACKAGES` bez integrity | Vysoká | manifest, update plugin |
| `allowBackup` bez pravidel | Střední | manifest |
| Root v Dockeru, 50MB JSON limit | Střední | `Dockerfile`, `server/_core` |
| Chybí LICENSE při deklarovaném MIT | Nízká/právní | repo |

**Co je naopak v pořádku:** `shellQuote` správně quotuje vstupy, `takePersistableUriPermission` je použit korektně, `cleartext: false` v Capacitor konfiguraci, OAuth state nonce, HTTP-only secure cookie, žádné fake metriky (raději N/A).

---

## 11. Výkon

- **4,6 MB GLB** se načítá při každém mountu `SceneViewport`; ve VR 2×. Model by měl být komprimovaný (Draco/meshopt) a cachovaný.
- **WebGL kontexty se neuklízejí** při změně `eye`; hrozí `Too many active WebGL contexts`.
- **Renderer** běží s `antialias: true` a `pixelRatio 1.5` i na mobilu.
- **Celý strom `dashboardSurface`** se překresluje při každé změně stavu; chybí memoizace panelů.
- **`runtimeEvents`, `terminal`, `messages`** rostou bez limitu.
- **Bundle**: Three.js + všechny shadcn komponenty + 1 437 řádků showcase (pokud se importují) — bez code splitu.
- **Build**: Tailwind v4 + Lightning CSS; na arm64 Androidu se nativní modul nenainstaluje, takže build je vázaný na x86 CI.

Reálné měření výkonu neproběhlo (bez zařízení/prohlížeče); výše uvedené jsou statické nálezy.

---

## 12. Repozitář, historie a dokumentace

- **Historie:** 22 commitů, vše od jednoho autora, bez PR review. Commit `f328866` („Replace demo runtime data with real integrations“) odstranil styly a zavedl regresi, která zůstala.
- **Velikost:** 30,6 MB sledovaného obsahu, z toho 29,4 MB modely. Git objekty jsou malé díky kompresi, ale clone/worktree je zbytečně těžký.
- **Chybějící soubory:** `LICENSE` (package.json přitom uvádí MIT), `SECURITY.md`, `CHANGELOG.md`, `.editorconfig`, šablony pro issues.
- **Dokumentace vs. realita:** největší problém projektu. `funkcemi.md` a `real-funkce-todo.md` fungují jako seznam přání, ne jako stav. Doporučuji je přepsat na „implementováno / ověřeno / plánováno“ a v CI vynutit, aby tvrzení měla test.

---

## 13. Co funguje dobře

- Jasný produktový záměr a čitelná struktura repozitáře.
- TypeScript prochází bez chyb (`pnpm check`, exit 0).
- Základní testy procházejí (6/6) a testovací infrastruktura existuje.
- `shellQuote()` je implementován správně, včetně vnořených apostrofů.
- Práce se SAF URI je na úrovni granted permissions korektní.
- `cleartext: false`, OAuth `state` nonce, HTTP-only secure cookie.
- Místo vymyšlených hodnot aplikace zobrazuje N/A.
- CI koncept (build APK, artefakt, release) je rozumný základ.
- `android/gradlew` je v Gitu s právy `100755`, takže CI ho spustí.

---

## 14. Doporučený postup

### Fáze 1 — zastavit krvácení (1–2 dny)
1. Obnovit `index.css` z `7fe940c` + `@import "tailwindcss"` + `:root` proměnné.
2. Opravit `split("\n")` a `split("\t")` na ř. 127 a 261, doplnit testy parseru.
3. Opravit W08 (`event.includes("Diff:")`) a `git diff` bez `--stat`.
4. Sjednotit výběr agenta na jediný zdroj pravdy (`visibleAgents` + stabilní ID).

### Fáze 2 — bezpečnost a distribuce (3–5 dní)
5. Allowlist + timeout + limit výstupu v `TermuxBridgePlugin`, `FLAG_IMMUTABLE`.
6. Release signing, rostoucí `versionCode`, SHA-256 v manifestu a verifikace před instalací.
7. Manifest stahovat nativně nebo přes CORS-friendly endpoint; publikovat z tagu, ne z každého push.
8. Zjistit, proč `latest` zůstal na `f42ebb5`, a obnovit publikování.
9. `allowBackup="false"` nebo explicitní backup pravidla.

### Fáze 3 — kvalita (1–2 týdny)
10. Doplnit testy pro `termux.ts`, `app-update.ts`, `project-storage.ts`, výběr agenta, sessions.
11. Přidat `pnpm test` do CI, pinnout akce na SHA, omezit oprávnění workflow.
12. Odstranit mrtvý serverový template a `ComponentShowcase` (nebo je zapojit).
13. Opravit SAF cestu pro SD kartu a `displayName`.
14. Uklidit repozitář: Git LFS nebo externí hosting modelů, LICENSE, `.gitignore` pro lokální artefakty.

### Fáze 4 — produkt (průběžně)
15. Perzistence projektů, delete/rename, obnova `.agentvr/project.json`.
16. Pořádná navigace a odstranění falešných tlačítek.
17. Optimalizace 3D (komprese, sdílený renderer, disposal textur, jeden kontext).
18. Přístupnost: lang, zoom, focus, klávesnice, kontrast.
19. Přepsat dokumentaci podle skutečného stavu.

---

## 15. Příloha — ověření a limity

### Spuštěné kontroly

| Kontrola | Příkaz | Výsledek |
|---|---|---|
| Typecheck | `pnpm check` (`tsc --noEmit`) | **PASS**, exit 0 |
| Testy (single-thread) | `vitest run --pool=threads --poolOptions.threads.singleThread` | **PASS**, 2 soubory / 6 testů |
| Testy (výchozí) | `vitest run` | **FAIL** — EPIPE v tinypool forks (prostředí) |
| Web build | `vite build` | **NELZE** — `Cannot find module '../lightningcss.android-arm64.node'` |
| Instalace závislostí v pracovní složce | `pnpm install` | **FAIL** — EACCES/symlink na exFAT |
| Instalace v kopii | `pnpm install --ignore-scripts` | PASS (omezeně) |
| Android build | `./gradlew assembleDebug` | **NEPROVEDENO** — chybí Android SDK/zařízení |
| Update manifest | `curl -I .../latest.json` | 302 → 200, **bez ACAO**; `build f42ebb5`, `run 17` |
| Historie | `git log`, `git show` | 22 commitů, HEAD `54f38de` |
| Velikost | `git ls-tree -r -l` | 30,6 MB celkem; 29,4 MB modely |

### Limity auditu

- **Nebyl testován běh APK na zařízení.** Závěry o chování mostů jsou ze statické analýzy kódu.
- **Nebyl proveden vizuální test v prohlížeči** (Chrome není v prostředí). Rozbité styly jsou doloženy analýzou CSS a tříd, ne screenshotem.
- **Produkční build nešel lokálně zopakovat** kvůli chybějícímu nativnímu Lightning CSS modulu pro arm64; v CI na x86 by měl projít.
- **CORS závěr** vychází z HTTP hlaviček a chování WebView; doporučuji potvrdit na reálném zařízení.
- **Workflow runs** nešlo ověřit kvůli rate limitu GitHub API (neautentizovaný požadavek).
- Opravy nebyly provedeny — jde výhradně o audit.

---

*Report vygenerován 19. 11. 2026. Repozitář: `https://github.com/insanebadpc/manus_tvorba`, auditovaný commit `54f38de`.*
