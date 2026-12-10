# Work Diary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single offline HTML file, `work-diary.html`, for an intern: a calendar with a morning/afternoon diary, a task table with ticked subtasks and 4 statuses, and a weekly summary. Data is saved to a JSON file in a synced folder.

**Architecture:** Source lives in small classic-script files under `src/`. Each file defines one global object, `WDxxx`, and also does `module.exports` so Node can test it. `build.js` inlines CSS and JS, in a fixed order, into `dist/work-diary.html`. Pure logic (dates, model, summary, search, sanitize, sync decisions) is unit-tested with `node --test`. The browser-only layers (storage, editor, UI) are checked in Chrome through `#demo` mode, which uses in-memory storage.

**Tech Stack:** Vanilla JS (ES2020), HTML, CSS, Node 24 built-in `node:test` (dev only), Chrome/Edge File System Access API, IndexedDB. No runtime dependencies and no CDN.

**Spec:** `docs/superpowers/specs/2026-12-09-work-diary-design.md`

## Global Constraints

- Ship one file, `dist/work-diary.html`. It opens via `file://` with no network requests and no `<script src>` or `<link href>` pointing to external URLs.
- It targets Chrome/Edge only, and must not crash on other browsers. If `window.showSaveFilePicker` is missing, show a Thai message: "กรุณาเปิดด้วย Google Chrome หรือ Microsoft Edge".
- All UI text is Thai. Display years as พ.ศ. (ค.ศ. + 543). Weeks start Monday.
- Store dates as local `YYYY-MM-DD`. Never use `toISOString()` to build a date key.
- Statuses: `not_started` = "ยังไม่เริ่ม", `in_progress` = "กำลังทำ", `waiting_backend` = "รอหลังบ้าน", `done` = "เสร็จ".
- Count late and overdue days in calendar days. Holidays are for display only.
- Autosave debounce is 1000 ms. There is no Save button and no Edit button. Every text field is editable in place.
- Rich-text whitelist: `p, br, h3, strong, ul, ol, li`, with no attributes.
- Keep 14 daily auto-backups in IndexedDB.
- Source file pattern (every `src/*.js` except `src/ui/*` follows it):
  ```js
  const WDDates = (() => { /* ... */ return { toISO, /* ... */ }; })();
  if (typeof module !== 'undefined') module.exports = WDDates;
  ```
  Dependencies inside a file: `const D = typeof module !== 'undefined' ? require('./dates.js') : WDDates;`

## Review Focus

1. **Before 07:00 in Thailand (UTC+7), "today" must still be the local date.** Tested in Task 2 by `toISO uses local date components`.
2. **A week can cross a month or year boundary** (28 Dec 2026 to 3 Jan 2027). The title and summary should show `28 ธ.ค. 2569 – 3 ม.ค. 2570` and include tasks from both years. Tested in Task 2 by `weekRange crosses year` and in Task 6 by `summary across year boundary`.
3. **Pasted content from web pages, Slack or Google Sheets** (spans with styles, `<img onerror>`, `<script>`) must be reduced to whitelisted tags. Thai text and emoji must survive. Tested in Task 4.
4. **A data file that is older or hand-edited** (missing `settings`, `statusHistory`, `subtasks`, or `days[x].afternoon`) must load without errors, with defaults filled in. Tested in Task 5 by `normalizeData fills defaults`.
5. **Deleting a task that diary days link to** must remove the links and leave the rest of the day intact. Tested in Task 5 by `deleteTask removes links`.

---

## File Structure

```
build.js                  inline src → dist/work-diary.html
package.json              "test": "node --test tests/", "build": "node build.js"
src/index.html            page template with <!-- STYLES --> and <!-- SCRIPTS --> markers
src/styles.css            all styles incl. @media print
src/dates.js              WDDates: local date keys, Thai formatting, month grid, weeks
src/holidays.js           WDHolidays: built-in Thai holidays 2026–2027 + merge with custom
src/sanitize.js           WDSanitize: sanitizeHtml, htmlToText
src/model.js              WDModel: data shape, tasks, statuses, subtasks, diary links
src/summary.js            WDSummary: weekly summary + plain-text export
src/search.js             WDSearch: full-text search over days and tasks
src/syncLogic.js          WDSync: pure decisions for reload/conflict/backup pruning
src/storage.js            WDStorage: File System Access + IndexedDB (browser only)
src/editor.js             WDEditor: contenteditable rich-text field (browser only)
src/ui/app.js             WDApp: state, debounced save, tab routing, status pill
src/ui/calendar.js        month grid view
src/ui/dayPanel.js        diary panel for a selected date
src/ui/tasksView.js       task table + filters
src/ui/taskDetail.js      task side panel (fields, subtasks, history)
src/ui/summaryView.js     weekly summary tab
src/ui/searchBox.js       search input + dropdown
src/ui/settings.js        holidays editor, backups, welcome/setup screen
tests/*.test.js           node:test unit tests
```

Script order in the build is: dates, holidays, sanitize, model, summary, search, syncLogic, storage, editor, ui/calendar, ui/dayPanel, ui/taskDetail, ui/tasksView, ui/summaryView, ui/searchBox, ui/settings, ui/app.

---

### Task 1: Project setup, build, and File System Access spike

**Files:**
- Create: `package.json`, `build.js`, `src/index.html`, `src/styles.css` (minimal), `.gitignore` (`dist/` not ignored — it is the deliverable), `spike/fsa-spike.html`

**Interfaces:**
- Produces: `node build.js` writes `dist/work-diary.html`. The template markers are `<!-- STYLES -->` and `<!-- SCRIPTS -->`. `build.js` exports `SCRIPT_ORDER` (array of paths). A missing file in the order fails the build with a non-zero exit.

- [ ] **Step 1:** `git init`, then create `package.json` with scripts `test` and `build`.
- [ ] **Step 2:** Write `spike/fsa-spike.html`, a standalone page with two buttons:
  - "Create file" calls `showSaveFilePicker`, writes `{"t":Date.now()}`, and stores the handle in IndexedDB `wd-spike/handles`.
  - "Reopen" reads the handle from IndexedDB, calls `queryPermission` and then `requestPermission({mode:'readwrite'})`, reads the file, and writes a new value.
  - It prints `isSecureContext` and `typeof showSaveFilePicker` on load.
- [ ] **Step 3:** Open `file:///.../spike/fsa-spike.html` in Chrome on this Windows machine. Expected: `isSecureContext: true` and `function`. Then ask the user to click Create, reload the page, and click Reopen, and confirm the file content changed. **If any part fails, STOP and report to the user. Do not switch approach.**
- [ ] **Step 4:** Write `build.js`. It reads the template, inlines `src/styles.css` inside `<style>`, and inlines each script in `SCRIPT_ORDER` inside one `<script>`, separated by `\n;\n`. For now it tolerates missing files only while env `WD_PARTIAL=1` is set. Write `src/index.html` with `<html lang="th">`, `<meta charset="utf-8">`, title "บันทึกการฝึกงาน", and root `<div id="app">`.
- [ ] **Step 5:** Run `WD_PARTIAL=1 node build.js`. Expected: `dist/work-diary.html` exists and contains no `<!-- SCRIPTS -->` marker.
- [ ] **Step 6:** Commit with `chore: project setup, build script, FSA spike`.

### Task 2: Dates (`src/dates.js`)

**Interfaces:**
- Produces `WDDates`:
  - `toISO(date: Date) -> string` (local Y-M-D)
  - `parseISO(iso) -> Date` (local midnight)
  - `today() -> string`
  - `addDays(iso, n) -> string`
  - `diffDays(aIso, bIso) -> number` (b − a, calendar days, DST-safe via UTC math on Y/M/D)
  - `weekStart(iso) -> string` (Monday)
  - `weekRange(iso) -> {start, end, days: string[7]}`
  - `monthGrid(year, month0) -> string[42]` (Monday-first, 6 rows, includes adjacent-month days)
  - `thaiMonthShort(m0)` / `thaiMonthLong(m0)`
  - `thaiDayShort(iso)` ("จ","อ","พ","พฤ","ศ","ส","อา")
  - `formatThai(iso, {long?:bool, weekday?:bool}) -> string`
  - `formatThaiRange(startIso, endIso) -> string`
  - `isWeekend(iso) -> bool`

- [ ] **Step 1:** Write `tests/dates.test.js`:
  - `toISO uses local date components`: `toISO(new Date(2026, 11, 9, 0, 30)) === '2026-12-09'`
  - `diffDays`: `diffDays('2026-12-08','2026-12-11') === 3`, `diffDays('2026-12-11','2026-12-08') === -3`, and `diffDays('2026-12-30','2027-01-02') === 3`
  - `weekStart`: `weekStart('2026-12-09') === '2026-12-07'` and `weekStart('2026-12-13') === '2026-12-07'` (Sunday belongs to the previous Monday)
  - `weekRange crosses year`: `weekRange('2027-01-01')` → `{start:'2026-12-28', end:'2027-01-03'}`, with `days.length === 7`
  - `monthGrid`: `monthGrid(2026, 11)[0] === '2026-11-30'`, length is 42, and it includes `'2026-12-31'`
  - `formatThai('2026-12-09', {weekday:true}) === 'พ. 9 ธ.ค. 2569'`
  - `formatThai('2026-12-09', {long:true, weekday:true}) === 'วันพุธที่ 9 ธันวาคม 2569'`
  - `formatThaiRange('2026-12-28','2027-01-03') === '28 ธ.ค. 2569 – 3 ม.ค. 2570'`
  - `formatThaiRange('2026-11-30','2026-12-06') === '30 พ.ย. – 6 ธ.ค. 2569'`
  - `formatThaiRange('2026-12-07','2026-12-13') === '7 – 13 ธ.ค. 2569'`
- [ ] **Step 2:** Run `node --test tests/dates.test.js`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `src/dates.js`.
- [ ] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5:** Commit with `feat: date utilities with Thai formatting`.

### Task 3: Thai holidays (`src/holidays.js`)

**Interfaces:**
- Produces `WDHolidays`:
  - `BUILT_IN: {[iso]: string}`
  - `forRange(startIso, endIso, custom: Array<{date, name, removed?:bool}>) -> {[iso]: string}`. Custom entries with `removed:true` hide a built-in holiday. Other custom entries add a holiday or override its name.

- [ ] **Step 1:** Research the official 2026 (พ.ศ. 2569) and 2027 (พ.ศ. 2570) Thai public and bank holidays. Prefer the Bank of Thailand holiday page (bot.or.th) and cabinet announcements. Include substitution days (ชดเชย) and lunar holidays (มาฆบูชา, วิสาขบูชา, อาสาฬหบูชา, เข้าพรรษา). If 2027 is not officially announced yet, include only its fixed-date holidays and add a comment `// 2570: lunar & substitution days not yet announced`. Record the source URLs in a comment.
- [ ] **Step 2:** Write `tests/holidays.test.js`:
  - `BUILT_IN['2026-12-10']` contains `'รัฐธรรมนูญ'`
  - `BUILT_IN['2026-12-31']` contains `'สิ้นปี'`
  - `BUILT_IN['2027-01-01']` contains `'ขึ้นปีใหม่'`
  - `forRange('2026-12-01','2026-12-31', [{date:'2026-12-10', removed:true}, {date:'2026-12-24', name:'หยุดบริษัท'}])` has no `'2026-12-10'` key and has `'2026-12-24' === 'หยุดบริษัท'`
- [ ] **Step 3:** Run the test. It should fail. Implement, then run again. Expected: PASS.
- [ ] **Step 4:** Commit with `feat: built-in Thai holidays 2569–2570`.

### Task 4: Sanitizer (`src/sanitize.js`)

**Interfaces:**
- Produces `WDSanitize`:
  - `sanitizeHtml(html: string) -> string`
  - `htmlToText(html: string) -> string`
  - `isEmptyHtml(html) -> bool`

  The implementation is a regex/tokenizer, with no DOM, so it runs in Node. Rules:
  - Drop `script, style, iframe, object, template, head` together with their content.
  - Map `b→strong`, `h1/h2/h4/h5/h6→h3`, and `div→p`.
  - Drop every attribute.
  - Remove other tags but keep their text.
  - Escape stray `<` in text.

- [ ] **Step 1:** Write `tests/sanitize.test.js`:
  - `sanitizeHtml('<span style="color:red">งาน 🎉</span>') === 'งาน 🎉'`
  - `sanitizeHtml('<b onclick="x()">A</b>') === '<strong>A</strong>'`
  - `sanitizeHtml('<img src=x onerror=alert(1)>ok') === 'ok'`
  - `sanitizeHtml('<script>alert(1)</script><p>x</p>') === '<p>x</p>'`
  - `sanitizeHtml('<h1>หัวข้อ</h1><ul><li>a</li></ul>') === '<h3>หัวข้อ</h3><ul><li>a</li></ul>'`
  - `sanitizeHtml('<div>a</div><div>b</div>') === '<p>a</p><p>b</p>'`
  - `htmlToText('<h3>fuelapp</h3><ul><li>เพิ่ม topic push</li><li>R8</li></ul>') === 'fuelapp\n• เพิ่ม topic push\n• R8'`
  - `htmlToText('<ol><li>a</li><li>b</li></ol>') === '1. a\n2. b'`
  - `htmlToText('<p>a &amp; b&nbsp;c</p>') === 'a & b c'`
  - `isEmptyHtml('<p><br></p>') === true`
- [ ] **Step 2:** Run the test (fail), implement, then run again. Expected: PASS.
- [ ] **Step 3:** Commit with `feat: rich-text sanitizer and text conversion`.

### Task 5: Data model (`src/model.js`)

**Interfaces:**
- Consumes: `WDDates.diffDays`, `WDDates.today`
- Produces `WDModel`:
  - `STATUSES` (ordered array of keys) and `STATUS_LABEL` (key → Thai)
  - `emptyData() -> Data`. Data shape follows spec §6, with `version:1`, `tasks:[]`, `days:{}`, and `settings:{customHolidays:[]}`.
  - `normalizeData(raw) -> Data`. Fills defaults on tasks, subtasks and days, and never throws on unknown fields.
  - `newId(prefix) -> string`
  - `createTask(data, {app, title, assignedBy, dueDate, detailHtml, receivedDate, receivedSlot}) -> Task`. It pushes the task, sets `status:'not_started'`, and sets `statusHistory:[{status:'not_started', date:receivedDate, waitingOn:null}]`.
  - `updateTask(data, id, patch) -> Task`. Changes to `status` must go through `setStatus`.
  - `setStatus(task, status, dateIso, waitingOn = null)`. It appends to the history. When the new status is `done`, it sets `completedDate = dateIso`. When moving away from `done`, it sets `completedDate = null`. When the new status is `waiting_backend`, it sets `task.waitingOn`.
  - `statusAsOf(task, iso) -> {status, waitingOn} | null`. Returns the last history entry with `date <= iso`, or `null` if `receivedDate > iso`.
  - `lateness(task, todayIso) -> {kind:'ontime'|'late'|'overdue', days} | null`
  - `addSubtask(task, text)`, `removeSubtask(task, subId)`, `moveSubtask(task, subId, toIndex)`
  - `toggleSubtask(task, subId, dateIso) -> {autoStarted:bool, allDone:bool}`. Unticking clears `doneDate`.
  - `copySubtasks(target, source)`. Appends copies with new ids and `done:false`. It skips texts that `target` already has.
  - `deleteTask(data, id)`. Also removes the id from every `days[*][slot].linkedTaskIds`.
  - `getDay(data, iso) -> Day` (read-only, with defaults) and `ensureDay(data, iso) -> Day` (creates the day)
  - `receivedOn(data, iso, slot) -> Task[]`
  - `linkTask(data, iso, slot, taskId)` (no duplicates) and `unlinkTask(...)`
  - `dueOn(data, iso) -> Task[]`
  - `hasEntry(data, iso) -> bool`. True if either slot has non-empty notes or links, or a task was received that day.
  - `distinctValues(data, 'app'|'assignedBy') -> string[]`. Sorted, non-empty values.

- [ ] **Step 1:** Write `tests/model.test.js`, including:
  - `createTask sets history`: after `createTask(d,{title:'A', receivedDate:'2026-12-04', receivedSlot:'morning'})`, `statusHistory[0]` deep-equals `{status:'not_started', date:'2026-12-04', waitingOn:null}`
  - `setStatus done sets completedDate`, and moving back to `in_progress` sets it to `null`
  - `lateness`:
    - due `12-08`, done `12-08` → `{kind:'ontime', days:0}`
    - due `12-08`, done `12-11` → `{kind:'late', days:3}`
    - not done, due `12-08`, today `12-09` → `{kind:'overdue', days:1}`
    - not done, today equals due → `null`
    - no due date → `null`
  - `statusAsOf`: history `[ns@12-01, in_progress@12-03, waiting_backend@12-10 'พี่เมฆ']`:
    - as of `12-06` → `{status:'in_progress', waitingOn:null}`
    - as of `12-10` → waiting with `'พี่เมฆ'`
    - as of `11-30` → `null`
  - `toggleSubtask auto-starts`: the first tick on a `not_started` task → `{autoStarted:true, allDone:false}` and the status becomes `in_progress`. Ticking the last subtask → `allDone:true` while the status stays `in_progress`.
  - `copySubtasks skips duplicates`: target `['R8']`, source `['R8','targetSdk']` → target texts `['R8','targetSdk']`, all `done:false`
  - `deleteTask removes links`: after linking on `12-09` morning and deleting the task, `getDay(d,'2026-12-09').morning.linkedTaskIds` deep-equals `[]` and its `notesHtml` is unchanged
  - `normalizeData fills defaults`: `normalizeData({tasks:[{id:'t1', title:'x'}], days:{'2026-12-09':{morning:{notesHtml:'a'}}}})` gives `settings.customHolidays` deep-equal to `[]`, task `subtasks` of `[]`, task `statusHistory.length === 1`, and day `afternoon.notesHtml === ''`
  - `receivedOn` uses `receivedDate`/`receivedSlot`. Changing `receivedDate` via `updateTask` moves the task.
- [ ] **Step 2:** Run the tests (fail), implement, then run again. Expected: PASS.
- [ ] **Step 3:** Commit with `feat: data model for tasks, statuses, subtasks, diary links`.

### Task 6: Weekly summary (`src/summary.js`)

**Interfaces:**
- Consumes: `WDModel.statusAsOf`, `WDModel.lateness`, `WDModel.getDay`, `WDDates.weekRange/formatThai/formatThaiRange`, `WDSanitize.htmlToText`
- Produces `WDSummary`:
  - `buildWeek(data, anyIsoInWeek) -> {start, end, done:[{task, lateness}], inProgress:[{task, doneSubtasks:Subtask[]}], waiting:[{task, waitingOn}], received:Task[], days:[{date, morning:{notesHtml, linked:Task[]}, afternoon:{...}}]}`
    - `done`: `completedDate` falls in the week and `statusAsOf(end).status === 'done'`
    - `inProgress`/`waiting`: decided by `statusAsOf(end)`
    - `doneSubtasks`: subtasks whose `doneDate` falls in the week
    - `days`: only days where `hasEntry` is true
  - `toText(summary, data) -> string`

- [ ] **Step 1:** Write `tests/summary.test.js`:
  - `summary uses status as of week end`: a task in progress on 12-03 and done on 12-09. `buildWeek(d,'2026-12-01')` puts it in `inProgress`, not in `done`.
  - `done with lateness`: due 12-02, done 12-04 → `done[0].lateness` deep-equals `{kind:'late', days:2}`
  - `summary across year boundary`: tasks received on 2026-12-29 and 2027-01-02 both appear in `buildWeek(d,'2027-01-01').received`
  - `toText` for a week with one on-time done task "fuelapp – อัปเดต SDK" (due 12-08, done 12-08), one waiting task "ต่อพารามนอกแอป" (รอ "หลังบ้านพี่เมฆ"), and morning notes `<ul><li>แก้บั๊ก</li></ul>` on 12-08 equals exactly:
    ```
    สรุปงานสัปดาห์ 7 – 13 ธ.ค. 2569

    ✅ งานที่เสร็จ (1)
    • fuelapp – อัปเดต SDK (ทันกำหนด)

    🕓 รอหลังบ้าน (1)
    • ต่อพารามนอกแอป — รอ: หลังบ้านพี่เมฆ

    📅 บันทึกรายวัน
    อ. 8 ธ.ค. 2569
      เช้า:
      • แก้บั๊ก
    ```
    Empty sections are omitted. The task label is `app – title` when `app` is set, otherwise `title`. Late tasks show `(เลท N วัน)`. In-progress tasks show `(n/m)` subtask progress.
- [ ] **Step 2:** Run the tests (fail), implement, then run again. Expected: PASS.
- [ ] **Step 3:** Commit with `feat: weekly summary and text export`.

### Task 7: Search (`src/search.js`)

**Interfaces:**
- Produces `WDSearch.search(data, query) -> Array<{type:'day', date, slot, snippet} | {type:'task', taskId, date, snippet}>`
  - Case-insensitive substring search over `htmlToText(notesHtml)`, `title`, `app`, `assignedBy`, `htmlToText(detailHtml)`, and subtask texts.
  - The `date` of a task result is its `receivedDate`.
  - Snippets are up to 40 chars around the match, with `…` added on whichever side was cut.
  - Results are sorted by date descending, at most 50.
  - A query trimmed to under 2 chars returns `[]`.

- [ ] **Step 1:** Write tests:
  - `finds diary text`: `'R8'` matches a day's afternoon notes and returns `{type:'day', slot:'afternoon'}`
  - `finds subtask`: `'targetsdk'` (lower case) matches a subtask "อัปเดต targetSdk"
  - `sorted desc`
  - `short query empty`
- [ ] **Step 2:** Run the tests (fail), implement, then run again. Expected: PASS.
- [ ] **Step 3:** Commit with `feat: full-text search`.

### Task 8: Sync logic and storage (`src/syncLogic.js`, `src/storage.js`)

**Interfaces:**
- Produces `WDSync` (pure, tested):
  - `decideOnFocus({fileModified, lastKnown, dirty}) -> 'none'|'reload'|'ask'`
  - `decideBeforeWrite({fileModified, lastKnown}) -> 'write'|'ask'`
  - `pruneBackups(dates: string[], keep=14) -> string[]` (the dates to delete: the oldest beyond `keep`)
- Produces `WDStorage` (browser):
  - `async init() -> {state:'unsupported'|'needs-setup'|'needs-permission'|'ready', fileName?}`
  - `async createFile() -> void` (suggested name `work-diary-data.json`)
  - `async openFile() -> void`
  - `async grantPermission() -> bool` (must be called from a click)
  - `async load() -> Data` (normalized, updates `lastKnown`, takes the daily snapshot)
  - `async save(data) -> {ok:true} | {ok:false, conflict:true} | {ok:false, error:string}`
  - `async forceSave(data)`
  - `async checkExternalChange(dirty) -> 'none'|'reload'|'ask'`
  - `async listBackups() -> string[]`
  - `async readBackup(date) -> Data`
  - `downloadCopy(data)` (filename `work-diary-backup-YYYY-MM-DD.json`)
  - `async importFile() -> Data`
  - When `location.hash === '#demo'`, use an in-memory adapter that starts with sample data, so the UI can be tested without file dialogs.
  - IndexedDB database `work-diary` has stores `handles` (key `'data'`) and `backups` (key = ISO date).

- [ ] **Step 1:** Write `tests/sync.test.js`:
  - `decideOnFocus({fileModified:200, lastKnown:100, dirty:false}) === 'reload'`
  - `decideOnFocus({..., dirty:true}) === 'ask'`
  - `decideOnFocus({fileModified:100, lastKnown:100, dirty:true}) === 'none'`
  - `decideBeforeWrite({fileModified:200, lastKnown:100}) === 'ask'`
  - `pruneBackups` of 16 consecutive dates returns the oldest 2
- [ ] **Step 2:** Run the tests (fail), implement `src/syncLogic.js`, then run again. Expected: PASS.
- [ ] **Step 3:** Implement `src/storage.js` using the spike code from Task 1. Set `lastKnown = file.lastModified` after every read and every write.
- [ ] **Step 4:** Commit with `feat: file storage with conflict checks and daily backups`.

### Task 9: Rich-text editor (`src/editor.js`)

**Interfaces:**
- Produces `WDEditor.create(container: HTMLElement, {html, placeholder, onChange(html)}) -> {getHtml(), setHtml(html), focus(), el}`
  - Always `contenteditable`, with no edit mode.
  - Calls `onChange(sanitizeHtml(innerHTML))` on input.
  - Shows a small toolbar while focused: H (heading `h3` toggle), **B**, • list, 1. list.
  - Ctrl/⌘+B makes text bold.
  - Typing `- ` or `* ` at line start makes a bullet list, `1. ` a numbered list, and `# ` a heading.
  - Paste inserts `sanitizeHtml(clipboard html || escaped text)`.
  - Enter on an empty list item exits the list.
  - Uses `document.execCommand` (still supported in Chrome) for formatting.

- [ ] **Step 1:** Implement it. Add a dev page `spike/editor-demo.html` that loads `src/sanitize.js` and `src/editor.js` and logs `onChange`.
- [ ] **Step 2:** In Chrome, verify by hand each behavior: typing `- ` then text gives `<ul><li>`; ⌘/Ctrl+B; pasting from a styled web page leaves only whitelisted tags in the logged HTML; Enter on an empty bullet exits the list. Expected: all four work.
- [ ] **Step 3:** Commit with `feat: inline rich-text editor`.

### Task 10: App shell, calendar, and day panel

**Files:** `src/ui/app.js`, `src/ui/calendar.js`, `src/ui/dayPanel.js`, `src/ui/settings.js` (welcome/setup screen only), `src/styles.css`, `src/index.html`

**Interfaces:**
- Produces `WDApp`:
  - `state = {data, selectedDate, viewMonth:{y,m0}, tab:'calendar'|'tasks'|'summary', dirty}`
  - `WDApp.mutate(fn)` applies `fn(data)`, sets `dirty`, re-renders, and schedules a save after 1000 ms
  - `WDApp.goToDate(iso)`, `WDApp.openTask(id)`, `WDApp.setTab(tab)`
  - The status pill shows "กำลังบันทึก…", "✓ บันทึกแล้ว", or a red persistent "⚠ บันทึกไม่สำเร็จ – คลิกเพื่อลองใหม่"
  - Re-rendering must not replace an editor that has focus. Only re-render the regions whose data changed, or skip the editor that is focused.
  - On `visibilitychange` to visible, it calls `checkExternalChange`. On `'ask'`, it shows a modal with two choices: "ใช้ข้อมูลจากไฟล์" and "เขียนทับด้วยข้อมูลบนเครื่องนี้".
  - On `beforeunload` while dirty, it flushes the save immediately.
- Calendar:
  - Header has ◀ ▶, the month and year in พ.ศ., and a "วันนี้" button
  - Weekday header จ อ พ พฤ ศ ส อา
  - Each cell shows a dot if `hasEntry` is true, and due-task chips (red if overdue). A chip's title attribute lists the task names.
  - Holidays come from `WDHolidays.forRange`, with a small name label and a tinted background
  - Weekends are faded, today has a ring, the selected day is highlighted, and adjacent-month days are dimmed
- Day panel:
  - The title is `formatThai(selected, {long:true, weekday:true})`, plus the holiday name if there is one
  - There are two sections, ช่วงเช้า and ช่วงบ่าย, each with:
    - "ได้รับงาน": `receivedOn` items, each showing app – title (ส่ง d MMM) and clickable to `openTask`, plus a "+ เพิ่มงานใหม่" quick form (app with datalist autocomplete, title, due date). The form calls `createTask` with the selected date and slot.
    - "ทำอะไรไปแล้ว": a `WDEditor`
    - "งานที่เกี่ยวข้อง": "+ แนบงาน" opens a searchable list of tasks that are not done. Each linked task shows its progress bar n/m, its subtask checkboxes (which call `toggleSubtask` with the selected date), and a "เสร็จทั้งงานวันนี้" button. When `allDone` is true, it shows the inline prompt "ทำเครื่องหมายว่าเสร็จทั้งงาน?". A ✕ unlinks the task.
- Welcome screen (when the state is not `ready`):
  - It offers "สร้างไฟล์ข้อมูลใหม่" and "เปิดไฟล์ข้อมูลที่มีอยู่", with this tip: "แนะนำให้เก็บไฟล์ไว้ในโฟลเดอร์ Google Drive เพื่อเปิดได้ทั้ง Mac และ Windows · ถ้าเห็นไฟล์ชื่อ (1) ซ้ำใน Drive แปลว่าแก้พร้อมกันสองเครื่อง ให้เลือกไฟล์ที่ใหม่กว่า"
  - In the `needs-permission` state, it shows one button: "เปิดไฟล์ข้อมูล (name)"
  - In the `unsupported` state, it shows the browser message

- [ ] **Step 1:** Implement the shell, calendar, day panel, and welcome screen, then run `node build.js`.
- [ ] **Step 2:** Open `dist/work-diary.html#demo` in Chrome and verify:
  - Today is selected on load
  - Clicking another date swaps the panel instantly
  - Typing in the morning editor shows "✓ บันทึกแล้ว" about 1 s later, and the cell gets a dot
  - Adding a task from the panel shows it under ได้รับงาน, with a chip on its due date
  - Ticking a linked subtask updates n/m
  - 10 ธ.ค. shows "วันรัฐธรรมนูญ"
  Expected: all pass, and the console has no errors.
- [ ] **Step 3:** Open `dist/work-diary.html` (no hash) and verify the welcome screen. Create a file, type a note, reload, grant permission, and check the note is still there.
- [ ] **Step 4:** Commit with `feat: app shell, calendar and daily diary`.

### Task 11: Task table and task detail

**Files:** `src/ui/tasksView.js`, `src/ui/taskDetail.js`

**Interfaces:**
- Consumes: the `WDModel` task functions and `WDApp.mutate/openTask/goToDate`
- Table:
  - Columns are แอป · ชื่องาน · งานย่อย (n/m with bar) · ผู้มอบหมาย · วันที่ได้รับ · กำหนดส่ง · วันที่เสร็จ · สถานะ (inline `<select>`) · ผลลัพธ์ badge (🟢 ทันกำหนด / 🔴 เลท N วัน / 🔴 เลยกำหนด N วัน)
  - Filter chips are ยังไม่เสร็จทั้งหมด (default) · ยังไม่เริ่ม · กำลังทำ · รอหลังบ้าน · เสร็จ · ทั้งหมด
  - Sort by due date ascending, with no-due tasks last
  - A "+ เพิ่มงาน" button creates a task received today in the morning slot and opens its detail panel
  - Choosing รอหลังบ้าน in the select prompts inline for "รอใคร/รออะไร"
- Detail side panel:
  - Every field is editable in place (date inputs for dates; app and assignedBy use datalists from `distinctValues`)
  - `completedDate` is editable when the task is done
  - The detail field uses `WDEditor`
  - The subtask list supports add (Enter in a new-item input), tick, delete, and drag to reorder
  - A "คัดลอกงานย่อยจากงานอื่น" picker lists other tasks with their subtask counts and calls `copySubtasks`
  - A "ประวัติ" section lists diary dates where the task is linked or was received, plus its status history entries. Clicking a date calls `goToDate`.
  - "ลบงาน" asks for confirmation (`confirm('ลบงาน "…" ใช่ไหม?')`) and then calls `deleteTask`

- [ ] **Step 1:** Implement, then run `node build.js`.
- [ ] **Step 2:** In `#demo`, verify:
  - Filters work
  - Setting the status to เสร็จ fills วันที่เสร็จ with today and shows the correct badge
  - Copying subtasks from another task adds unticked items without duplicates
  - Reordering by drag persists after switching tabs
  - Deleting a linked task removes it from the day panel
  - Clicking a ประวัติ date jumps to the calendar
  Expected: all pass, and the console is clean.
- [ ] **Step 3:** Commit with `feat: task table and task detail panel`.

### Task 12: Weekly summary view, search UI, and settings

**Files:** `src/ui/summaryView.js`, `src/ui/searchBox.js`, `src/ui/settings.js`, `src/styles.css` (`@media print`)

- Summary tab:
  - The week picker defaults to `weekStart(addDays(today,-7))`, with ◀ ▶ and the title "สรุปสัปดาห์ " followed by `formatThaiRange`
  - It renders the `buildWeek` sections in spec order, with badges and progress bars, and the daily notes as sanitized HTML
  - "คัดลอกเป็นข้อความ" copies `toText` to the clipboard and shows the toast "คัดลอกแล้ว"
  - "พิมพ์ / PDF" calls `window.print()`. The print CSS hides the top bar and buttons and prints only the summary.
- Search: an input in the top bar, debounced 200 ms. Results show in a dropdown with date (`formatThai`), slot label or "งาน", and snippet with the match in `<mark>`. Clicking a day result calls `goToDate` and switches to calendar. Clicking a task result calls `openTask`. Esc closes the dropdown.
- Settings (⚙ menu):
  - "วันหยุด": lists built-in and custom holidays for the visible year. You can add a custom one (date and name), hide a built-in one (`removed:true`), or delete a custom one.
  - "สำรองข้อมูล": "ดาวน์โหลดสำเนา", "นำเข้าจากไฟล์" (confirm before replacing), and "กู้คืนจากสำเนาอัตโนมัติ" (lists dates, confirm, then `mutate` to replace data)
  - "เปลี่ยนไฟล์ข้อมูล"

- [ ] **Step 1:** Implement, then run `node build.js`.
- [ ] **Step 2:** In `#demo`, verify:
  - Last week is shown by default
  - The copied text pasted into Notepad matches the `toText` format
  - Print preview shows only the summary
  - Searching "targetSdk" shows matching tasks, and clicking one opens it
  - Adding the custom holiday 24 ธ.ค. "หยุดบริษัท" shows it on the calendar
  - Hiding 10 ธ.ค. removes its label
  Expected: all pass.
- [ ] **Step 3:** Commit with `feat: weekly summary view, search, settings`.

### Task 13: Final verification and user guide

**Files:** `README.md` (Thai, short), `build.js` (drop `WD_PARTIAL` tolerance)

- [ ] **Step 1:** Run `npm test`. Expected: every test passes. Run `node build.js`. Expected: exit code 0.
- [ ] **Step 2:** Check `dist/work-diary.html`: grep for `http://` and `https://` in `src=` or `href=`. Expected: none.
- [ ] **Step 3:** End-to-end in Chrome, without the demo hash:
  1. Create a data file
  2. Add 2 tasks with subtasks, copy the subtasks between them, and fill in diary entries for this week and last week
  3. Mark one task late and set one to waiting
  4. Check the summary for last week
  5. Search
  6. Reload and grant permission, and check all the data is still there
  7. Edit the JSON file in Notepad, then focus the page and check the reload
  8. Edit both the page and the file, and check the conflict modal appears
- [ ] **Step 4:** Write `README.md` in Thai covering:
  - Install Chrome on the Mac and Google Drive for Desktop on both machines
  - Put `work-diary.html` anywhere and `work-diary-data.json` in the Drive folder
  - First-run steps on each machine
  - Never edit on both machines at once
  - Where the backups are
- [ ] **Step 5:** Commit with `docs: user guide; chore: strict build`.
