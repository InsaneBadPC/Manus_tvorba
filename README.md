# Orin – operační asistent

Aplikace i její hlavní asistent se jmenují **Orin**. Klient je React + Vite +
Capacitor (Android APK), úložiště paměti je lokální `agent-memory/` modul pro
Termux. Manus serverový template byl z projektu odstraněn; webový build je
čistě statický.

## Příkazy

- `pnpm dev` – Vite dev server (`PORT`, výchozí 3000).
- `pnpm build` – statický web build do `dist/public/`.
- `pnpm preview` – náhled produkčního web buildu.
- `pnpm check` / `pnpm test` – TypeScript a testy.
- Android: po `pnpm build` spusť `npx cap sync android` a `./gradlew assembleRelease` v `android/`.

Na Termuxu (arm64) výchozí `pnpm build` může selhat na chybějící nativní
`lightningcss.android-arm64` z Tailwindu 4; použij
`pnpm exec vite build --config vite.browser.config.ts` (bez Tailwind pluginu).
Testy mohou vyžadovat
`ESBUILD_BINARY_PATH=$PWD/node_modules/.pnpm/@esbuild+android-arm64@0.21.5/node_modules/@esbuild/android-arm64/bin/esbuild`.

## Lokální paměť a asistent

`agent-memory/` je modelově nezávislá paměť, skill router, MCP server a asistentská smyčka pro Termux. Běží na Node 24 (`node:sqlite` + FTS5) a nepotřebuje nové runtime závislosti.

```bash
node agent-memory/src/cli.ts context "jak se staví APK"
node agent-memory/src/cli.ts context "jak se staví APK" --semantic
node agent-memory/src/cli.ts memory-history
node agent-memory/src/cli.ts chat "Zjisti, jak se spouštějí testy, a spusť je"
node agent-memory/src/cli.ts ui --project manus_tvorba
```

Architektura je v `docs/memory-architecture.md`, asistent a samoučení v `docs/memory-phase2.md`, konfigurace v `docs/memory-config.md`.

## Bezpečnost a Termux

Termux setup a bezpečnostní pravidla jsou v `TERMUX-SETUP.md` a `SECURITY.md`.
Aktuální stav projektu a otevřená rizika jsou v `AUDIT.md`.
