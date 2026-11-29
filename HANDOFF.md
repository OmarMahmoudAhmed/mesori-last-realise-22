# Mesori i18n — handoff for the next agent

Arabic summary (ملخص): المشروع بقى بيدعم لغات متعددة. المحتوى من الداتابيز بيتقرأ باللغة المختارة،
والواجهة متترجمة جزئياً (حوالي 70%). الإنجليزي (en-US) لسه مخفي (`ready: false`) لحد ما الترجمة تكتمل.
الشغل المتبقي موضح تحت بالترتيب.

## 1. Where things are

- Repo: `repo/` (git, branch `i18n/infrastructure`, base `main`). Last commit: `HEAD` (see `git log -1`).
- The repo has NO push credentials in the sandbox. The user pushes from their machine.
- Project Supabase id: `nblmltwjkqlcixguiioq`. Migrations **001–026 are applied**. The user applied
  022 and 023 live and verified that anonymous `report_user`, `send_message` and
  `invite_friendly_match` calls all return `AUTH_REQUIRED`; the four notification i18n columns exist
  and no old rows needed backfilling. The user then applied 024, 025 and 026 in order.
  The user then applied **027** live; re-verified in the browser: `get_content` → HTTP 200
  (5 levels / 25 stages / 5 badges), all four `*_translations` tables readable as anon,
  and **no console errors or warnings** (the `❌ خطأ غير متوقع في تحميل المستويات` fallback is gone).
- Tests: `npx vitest run` → **157 pass, 0 fail** (9 test files).
- Build: `npx vite build` passes.
- After pulling on a machine with Android: run `npx cap sync android` once (registers `@capacitor/device`).

## 2. Commits on the branch (oldest → newest)

- `90ab436` archive unused `src/data/quizzes.js` in place (not deleted, header comment added)
- `0cce446` deps: i18next, react-i18next, @capacitor/device (+ android gradle registration)
- `94ea09c` i18n infrastructure: `src/i18n/*`, `main.jsx` waits for init
- `2216a67` DB: migrations 018, 019, 020
- `2130594` client reads content by language (AppContext, QuizPage, ProfilePage, PlayerProfileModal, content.js) + migration 021
- `b8741ed` phase 3: direction follows document language, physical→logical CSS utilities
- `7937d54`, `144e8ee`, `dd00ab2`, `1721b5f`, `97fa847`, `f36dc12`, `3043966`, `930c5ad`, `dc49ed8`: phase 4 batches 1–9
- `0679e47`, `5b886d7`, `03d5c6d`, `1fb99de`, `0195326`, `3fb3dfa`: phase 4 batches 10–15
- `9590379`: phase 5 batch 16 — stable `report_user` codes (migration 022), localized quiz load errors
- `85a3873`: phase 5 batch 17 — i18n keys on message/match-invite notifications (migration 023),
  stable `send_message` / `invite_friendly_match` codes
- `cc2d1e8`: phase 7 batch 18 — localized avatar labels (`avatar.*`)
- `4737450`: docs — this handoff + batch helper `i18n_util.py`
- `68fddf3`: phase 5 client reconciliation — `serverErrorText()` with code-named `errors.<CODE>` keys,
  three call sites switched, four contact-info codes, tests + handoff status after live migrations
- `7236fdc`: docs — mark avatar cleanup as done
- `9eda561`: phase 5 batch 19 — migration 024 (account/blocks/terms/search stable codes) + `BLOCK_SELF`
- `3e194d4`: phase 5 batch 20 — migration 025 (VS matchmaking stable codes) + `INVITE_NOT_FOUND`,
  `BOT_TOO_EARLY`, `NO_BOTS_AVAILABLE`
- `3119243`: phase 5 batch 21 — migration 026 (gameplay stable codes); all latest-definition Arabic
  `RAISE EXCEPTION` texts are now stable codes
- `62c46b7`: docs — mark migrations 024–026 applied live
- `7e445a7`: test — mock `./lib/platform` as native in `src/core-flows.test.jsx` (fixes the 3 age-gate failures)
- `fb6ebe1`: fix(live bug) — migration 027: SELECT grants on the four `*_translations` tables (see §5)
- `HEAD`: docs — mark migration 027 applied and verified live (`get_content` → 200, clean console)

## 3. Architecture (what exists and how it works)

### Languages
- `src/i18n/languages.js`: `LANGUAGES` registry. Each entry: `nativeName`, `dir`, `ready`.
  - `ar-EG`: ready, base language (content in DB base tables is Arabic).
  - `en-US`: `ready: false`. Flip to `true` ONLY when all visible UI strings are translated.
  - `BASE_LANGUAGE = 'ar-EG'`, `DEFAULT_LANGUAGE = 'en-US'`, `STORAGE_KEY = 'mesori.language'`.
- `src/i18n/resolveLanguage.js`: pure function. Order: saved choice (if ready) → device languages
  (exact match, then primary subtag: `en-GB`→`en-US`, `ar-SA`→`ar-EG`) → default (`en-US` if ready, else `ar-EG`).
- `src/i18n/deviceLanguages.js`: Capacitor `Device.getLanguageTag()` (1s timeout) + `navigator.languages`.
- `src/i18n/index.js`: `initI18n()` (called in `main.jsx` before render), `loadLanguage()` (lazy JSON import),
  `setLanguage(code)` (throws if not ready), `applyDocumentLanguage()` (sets `<html lang dir>`).
- `src/i18n/locales/ar-EG.json`, `en-US.json`: nested JSON, same key set (currently 324 keys each).
- `src/lib/serverErrors.js`: `serverErrorText(error, t?)` maps every stable server code to
  `errors.<CODE>` (`t` defaults to the global i18next instance). `messageErrorText`,
  `messageErrorTextAr`, `reportErrorText`, `messageErrorCode` and `reportErrorKey` remain as
  compatibility wrappers. The key check reports these as "unused" because they are looked up
  dynamically; the new test asserts that every code has a key in both locales.
- `src/lib/notificationText.js`: reads `title_key/title_params/body_key/body_params` from server notifications,
  falls back to stored Arabic text for old rows.

### Content (DB)
- `src/i18n/content.js`: `getContentLanguage()`, `fetchContent(lang)` (cached per language, failed requests
  not cached), `fetchBadgeCatalog(lang)`, `resetContentCache()` (tests only).
- Use `get_content` for levels/stages/badges, `get_stage_questions` for a stage's questions.

### Component pattern (use this everywhere)
```js
import { useTranslation } from 'react-i18next';
// inside the component, first line:
const { t } = useTranslation();
// JSX text:      {t('section.key')}
// attributes:    placeholder={t('section.key')}  aria-label={t('section.key')}
// interpolation: {t('section.key', { name: value })}   locale value: "Hi {{name}}"
// counts:        {t('section.key', { count: n })}
// module-level data (cannot call hooks): store labelKey, call t(item.labelKey) in render
```
- Keep the Arabic value in `ar-EG.json` EXACTLY equal to the original Arabic in the source (copy-paste).
- Keys are namespaced: `common.*`, `auth.*`, `profile.*`, `quiz.*`, `vs.*`, `vsLobby.*`, `leaderboard.*`,
  `report.*`, `notifications.*`, `ageGate.*`, `ageBlocked.*`, `blockedUsers.*`, `onboarding.*`, `settings.*`, `nav.*`, `header.*`.
- Reuse existing keys when the text is identical (e.g. `common.cancel`, `common.close`, `common.retry`,
  `common.loading`, `common.back`, `common.save`, `report.sending`).

### Direction
- `index.html` keeps static `lang="ar" dir="rtl"` (no flash for Arabic). `applyDocumentLanguage` overrides at startup.
- Components must NOT hardcode `dir=`. Use logical Tailwind classes: `ms-/me-`, `ps-/pe-`, `start-/end-`, `text-start/text-end`.
  Tailwind is 3.4+. Keep centering `left-1/2` as-is.
- Remaining `dir="ltr"` on BottomNav/Header/QuizPage is intentional (keeps those specific elements LTR).

### Database (applied)
- `018_i18n_read_functions.sql` + `018b` (live-only fix recorded as `i18n_018b_get_content_difficulty`): `localized_question(level, stage, id, lang)`, `get_content(lang)`.
- `019_i18n_rpc_language_param.sql`: `get_match_question(uuid, int, text default 'ar-EG')`,
  `get_current_match_state(uuid, text default 'ar-EG')`, `submit_quiz_answer(int,int,int,int,text default 'ar-EG')`.
  Old signatures dropped. Grants: authenticated + service_role. Correct answer always from base table.
- `020_translation_integrity.sql`: `question_translations.correct_index` (NOT NULL, equals base).
  Triggers reject translations with different option count or correct index; reject base option-count changes
  when translations disagree. Limitation: changing a base `correct_index` is NOT guarded — update translations manually.
- `021_i18n_client_reads.sql`: `get_content` now also returns `name_ar`/`name_en`; `get_stage_questions(level, stage, lang)`.
- Translations exist for all 393 questions, 5 levels, 25 stages, 6 badges (en-US). Verified option counts and correct_index.
- Question key everywhere is the triple `(level_id, stage_id, id)`. Never look up questions by `id` alone.

## 4. Remaining work (in priority order)

### A. Finish phase 4 — DONE (batches 10–15)
All user-visible UI strings are keyed. Remaining Arabic is comments/console logs, legal modals (phase 6),
intentional `messageFilter` rules/fallbacks, and legacy server-error fallbacks.
Key check (section 6): no missing keys in either locale; 324 keys per locale.

### B. Phase 5 — error codes / server notifications — core done
- Migration `022_report_error_codes.sql`: `report_user()` raises stable codes
  (`AUTH_REQUIRED`, `REPORT_SELF`, `REPORT_INVALID_REASON`, `REPORT_TARGET_NOT_FOUND`,
  `REPORT_DAILY_LIMIT`, `REPORT_MESSAGE_NOT_FOUND`).
  Note: the old client check for `'الحد اليومي'` never matched the real `'للحد اليومي'` server text — fixed by codes.
- Migration `023_notification_i18n_keys.sql`: adds `title_key/title_params/body_key/body_params`,
  backfills old message/match-invite rows, and redefines `send_message` / `invite_friendly_match`
  with stable codes plus i18n keys. `NotificationBell.jsx` reads them through `notificationText.js`.
- Client reconciliation (batch 18): `ReportModal`, `VsLobbyPage` and `PlayerProfileModal` now call
  `serverErrorText()`; `PlayerProfileModal` keeps the `TERMS_NOT_ACCEPTED` terms-modal branch and uses
  `serverErrorCode()` for it. All four `CONTACT_INFO_EMAIL|LINK|PHONE|SOCIAL` codes are localized to
  the same wording the client filter already used, so Arabic output is unchanged. Error keys were
  renamed from semantic camelCase to the exact code name (`errors.MESSAGE_SELF`, etc.);
  `errors.noSignedInUser` stays on its old name.
- `QuizPage.jsx` no longer renders raw `fetchError.message` / `err.message`.
- Client keeps legacy Arabic mapping during rollout (`serverErrors.js`, `notificationText.js`).
- Migrations 022 and 023 are **applied live** (see section 1). The external sandbox patch
  (`0b5fce3`, 9 files) was not available locally, so its semantics were reconstructed here on top
  of `4737450`; the two migrations were already in this branch from batches 16/17.
- Migration `024_account_errors_stable_codes.sql` (batch 19, **applied live**): `accept_terms`,
  `block_user`, `unblock_user`, `list_blocked_users` and `search_users_by_username` now raise
  `AUTH_REQUIRED`, `BLOCK_SELF` or `USER_NOT_FOUND` instead of Arabic text. Logic unchanged.
  `BLOCK_SELF` added to `serverErrors.js` + both locales. All five call sites already showed generic
  localized errors, so the UI does not change.
- Migration `025_vs_matchmaking_stable_codes.sql` (batch 20, **applied live**):
  `accept_friendly_match`, `decline_friendly_match`, `find_or_create_match` and `request_bot_match`
  now raise `AUTH_REQUIRED`, `INVITE_NOT_FOUND`, `BOT_TOO_EARLY` or `NO_BOTS_AVAILABLE`.
  Logic unchanged; new keys added to `serverErrors.js` + both locales. UI unchanged (call sites
  use generic localized errors).
- Migration `026_gameplay_stable_codes.sql` (batch 21, **applied live**): the last 8 functions
  raising Arabic text now raise stable codes — `forfeit_abandoned_match`, `get_current_match_state`,
  `get_match_question`, `record_stage_progress`, `submit_bot_answer`, `submit_match_answer`,
  `submit_quiz_answer`, `track_share`. New codes: `NOT_PARTICIPANT`, `MATCH_NOT_ACTIVE`,
  `QUESTION_NOT_OPEN`, `INVALID_QUESTION_INDEX`, `QUESTION_NOT_FOUND`, `PROGRESS_AUTH_REQUIRED`,
  `BOT_MATCH_NOT_YOURS`, `MATCH_STILL_ACTIVE`; `track_share` reuses `AUTH_REQUIRED`. Logic unchanged,
  with legacy Arabic mappings kept in `serverErrors.js` during rollout. The latest-definition scan
  now finds **0 functions raising Arabic text**. All client call sites already show generic localized
  errors, so the UI is unchanged.
- Migration `027_translation_table_grants.sql` (batch 22, **applied live + verified in the browser**): live browser smoke test
  found `get_content` failing for anon with `42501 permission denied for table level_translations`
  (HTTP 401). Root cause: the four `*_translations` tables never got a table-level `GRANT SELECT`,
  and PostgREST needs a GRANT in addition to RLS (same lesson as `levels`/`stages`/`questions` in 001).
  Live check: `level_translations`, `stage_translations`, `badge_translations` → 42501;
  `question_translations` already had SELECT → OK. The migration grants SELECT on all four to
  `anon`/`authenticated`/`service_role` and adds a permissive `Public translations read` policy
  (idempotent, no data changes). Until it runs, the app falls back to static levels with
  `❌ خطأ غير متوقع في تحميل المستويات` in the console.
  (`app_config` → 42501 for anon is INTENTIONAL: authenticated-only by design, migration 017.)

### C. Phase 6 — legal and filter (needs human/lawyer)
- `src/lib/legal.js`, `LegalModal.jsx`, `TermsConsentModal.jsx`: English US terms and privacy policy must be written and reviewed
  by a qualified lawyer. Do not ship machine-drafted legal text as final.
- Bump `TERMS_VERSION` when the text changes so users re-consent.
- The app targets school-age users. Review US children's privacy rules (COPPA) before enabling en-US.
- `messageFilter.js`: English rules (see A).

### D. Phase 7 — cleanup (in progress)
- `src/data/quizzes.js`: archived in place (done). Keep.
- `public/sw.js`: checked — there is no cache at all (every GET goes to the network), so no stale-language issue. Done.
- `src/data/avatars.jsx`: DONE — the six avatar labels use `avatar.*` keys (`cc2d1e8`).
- `src/data/userProfile.js`, `src/data/levels.js`: Arabic fallback data shown only before Supabase content loads
  (and in tests with an empty DB). Keep Arabic for `ar-EG`; localize via keys or archive only when live
  data is guaranteed.
- Duplicate level names: `AppContext` reads localized `level.name` plus `name_ar`/`name_en`.
  `nameEn` currently means the "Level N" card label, not translated content — decide before en-US launch.

### E. Phase 8 — verification (needs a real device)
- Device language matrix: `ar` → Arabic RTL; `en` → English LTR; `ja` / `fr` (unsupported) → English once en-US is ready.
- Visual RTL/LTR check on every screen (Arabic must look identical to before).
- VS match between two devices in different languages (options order must be identical for both players).
- Offline behaviour.
- Android: run `npx cap sync android`, rebuild native app.

### F. Japanese and more languages (later, user request)
- Planned: ja-JP, ko-KR, es-ES, de-DE, fr-FR. Steps: add entry in `languages.js`, add JSON locale + loader in `index.js`,
  add rows in `languages` table and the four `*_translations` tables, add `question_translations` rows (393 questions),
  add a CJK-capable font fallback for Japanese/Korean. Get native review for the Egyptian-history content.

## 5. Known issues / risks

- ~~Migration 027 not applied~~ — **done and verified live** (`get_content` → 200, no console errors).
- The 3 age-gate tests in `src/core-flows.test.jsx` are fixed test-only in `7e445a7`: `App.jsx` skips
  the gate when `!isNative()` (added in `ebac4b5` for the web/PWA), so the tests now mock
  `./lib/platform` as native to exercise the Android path. Product behavior unchanged.
- `questions.correct_index` is readable by anyone with the anon key (RLS `Public questions read` + client selects it).
  Pre-existing. A fix would serve quiz questions via an RPC that omits `correct_index` and validates answers server-side.
  `get_stage_questions` currently still returns `correct_index` to keep behaviour unchanged.
- `.env` with a service-role key is tracked in git (commit `33110e0`). The user has said they will handle it before upload.
  Do not print or copy the key. Rotate it and untrack `.env`.
- Commits are authored as "Claude <claude@anthropic.com>". Amend the author if needed.
- Japanese is NOT added yet (user will add later).
- `en-US` is `ready: false`. Do not flip it until visible strings and legal text are done, otherwise English users see mixed languages.

## 6. Verification snippets

Build and tests:
```
npx vite build
npx vitest run
```
Key check (every used key exists in both locales):
```
python3 - <<'PY'
import json, re, os
def flat(d, p=''):
    o = {}
    for k, v in d.items():
        o.update(flat(v, f'{p}{k}.') if isinstance(v, dict) else {f'{p}{k}': v})
    return o
ar = flat(json.load(open('src/i18n/locales/ar-EG.json', encoding='utf-8')))
en = flat(json.load(open('src/i18n/locales/en-US.json', encoding='utf-8')))
used = set()
for root, _, fs in os.walk('src'):
    for f in fs:
        if f.endswith(('.jsx', '.js')) and '.test.' not in f:
            txt = open(os.path.join(root, f), encoding='utf-8').read()
            used.update(re.findall(r"\bt\(\s*'([a-zA-Z0-9_.]+)'", txt))
            used.update(re.findall(r"labelKey:\s*'([a-zA-Z0-9_.]+)'", txt))
print('missing ar:', sorted(k for k in used if k not in ar))
print('missing en:', sorted(k for k in used if k not in en))
PY
```
Leftover visible Arabic in a file (excludes comments and console):
```
grep -nP '[\x{0600}-\x{06FF}]' FILE | grep -vP '^\d+:\s*(\*|//|/\*|\{/\*|\s*\*)' | grep -vP "// |/\*|\*/|console"
```

## 7. Batch method (how earlier batches were done)

`i18n_util.py` (repo root, not `tools/`) provides `run(path, sig_regex, items)`. Each item: `('sub'|'line', search, replacement, expected_count, key, ar, en)`.
- `sub` = substring that must occur exactly `expected_count` times.
- `line` = whole stripped line equal to `search`.
- Nothing is written unless every item matches; the Arabic value is asserted to exist in the original file (`git show HEAD:`).
- The hook `const { t } = useTranslation();` is inserted after the component signature and the import after the last top-level import.
- Put every batch in its own commit. Build and test after each batch.
