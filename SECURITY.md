# Bezpečnost Orin

## Hlášení zranitelností

Nezveřejňuj citlivé detaily v issues. Napiš vlastníkovi repozitáře přes GitHub
(`InsaneBadPC`) nebo použij privátní security advisory.

## Bezpečnostní model

- **Termux bridge**: aplikace spouští příkazy v Termuxu jen s uděleným
  `com.termux.permission.RUN_COMMAND` a `allow-external-apps=true`.
  Rizikové příkazy (`rm`, `git push`, `sudo`, pipe do shellu, …) vyžadují
  nativní potvrzení uživatele. Příkaz má limit délky, timeout 120 s (procesní
  skupina se po timeoutu ukončí) a omezený výstup.
- **Důvěryhodnost WebView**: libovolný kód běžící ve WebView může volat
  TermuxBridge. Nehostuj v aplikaci nedůvěryhodný cizí obsah a neumožňuj
  vzdálené načítání skriptů. Produkční build obsahuje CSP (povoluje jen vlastní
  skripty a inline bootstrap Capacitoru, spojení pouze na GitHub).
- **Aktualizace**: manifest i APK musí mít platný SHA-256 a manifest musí mít
  platný Ed25519 podpis `manifestSignature`. Nové buildy čtou manifest z
  `releases/latest/download/latest.json`, APK z verzovaného release tagu.
  Veřejný klíč je v `client/src/lib/app-update.ts`; privátní klíč se do repa
  necommituje a workflow ho čte z GitHub secretu `ORIN_MANIFEST_SIGNING_KEY`
  (base64 PEM, bez něj se release manifest nepublikuje).
- **Klíče**: API klíče nepatří do WebView `localStorage`; patří do Termux
  prostředí nebo Android secure storage.
- **Android**: `allowBackup=false`, `cleartext=false`, `allowMixedContent=false`.
  Release APK musí být podepsané certifikátem uvedeným v
  `android/EXPECTED_SIGNING_CERT_SHA256`.
