# Changelog

## Unreleased

### Opraveno
- Povinný SHA-256 update manifestu i APK v klientu a nativním `AppUpdateBridge`.
- Update manifest je podepsaný Ed25519 (`manifestSignature`) a klient podpis
  ověřuje před nabídnutím aktualizace.
- Non-primary SAF složka se odmítne s jasnou hláškou místo prázdného `termuxPath`.
- Produkční build dostal CSP hlavičku; JS bundle je rozdělený na `react`,
  `three`, `icons` a aplikaci.
- Sanitizace sentinelů zařízení (`-1`, `-127`, `0`) a clamp RAM; testy.
- `ProjectStoragePlugin` vrací čistý `displayName`; non-primary úložiště
  nevrací `content://` jako `termuxPath`.
- `allowBackup="false"` v Android manifestu.
- Dynamické hledání `agent-memory/src/cli.ts` bez hardcoded `Manus_tvorba`.
- MCP `skill_load` odmítá `draft`/`disabled` skilly.
- Termux bridge: nativní potvrzení rizikových příkazů a ukončení procesní
  skupiny po timeoutu.
- Update manifest přes `releases/latest/download/latest.json`, APK odkaz míří
  na verzovaný release tag.
- `lang="cs"`, viewport bez blokace zoomu, `SceneViewport` bez stale callbacku.
- Omezení localStorage polí na 200 položek.

### Uklizeno
- Odstraněn mrtvý Manus server/auth/tRPC template, `ComponentShowcase`,
  nepoužité shadcn komponenty a hooky.
- Odstraněn Manus debug collector z Vite configu, `client/public/__manus__/`,
  `manus-routes.json`, `keyboard-reference.png` a nepoužitý patch `wouter`.
- `package.json` zúžen na skutečně používané závislosti; lockfile regenerován.
- `vite.browser.config.ts` zapisuje do `dist/public` stejně jako hlavní build.
- GitHub Actions pinované na konkrétní commit SHA.
- Přidány `LICENSE`, `SECURITY.md`, `CHANGELOG.md` a aktuální dokumentace.
