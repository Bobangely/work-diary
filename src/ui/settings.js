// WDSettings — welcome / setup screen, and the settings tab (data file, backups, holidays).
const WDSettings = (() => {
  const { h, clear, fill } = WDDom;
  const D = WDDates;

  // ---------- welcome
  function renderWelcome(root, info, onReady) {
    const err = h('p', { class: 'form-error', role: 'alert' });
    const wrap = (fn) => async () => {
      err.textContent = '';
      try {
        await fn();
        await onReady();
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        err.textContent = 'ทำไม่สำเร็จ: ' + (e && e.message ? e.message : e);
      }
    };
    let body;
    if (info.state === 'unsupported') {
      body = [
        h('p', { class: 'lead', text: 'กรุณาเปิดด้วย Google Chrome หรือ Microsoft Edge' }),
        h('p', { text: 'เว็บนี้บันทึกข้อมูลลงไฟล์บนเครื่องของคุณโดยตรง ซึ่ง Safari และ Firefox ยังทำไม่ได้' }),
      ];
    } else if (info.state === 'needs-permission') {
      body = [
        h('p', { class: 'lead', text: 'ขออนุญาตเปิดไฟล์ข้อมูลอีกครั้ง' }),
        h('p', { text: 'Chrome ต้องให้คุณกดยืนยันหนึ่งครั้งทุกครั้งที่เปิดเว็บใหม่' }),
        h('div', { class: 'welcome-actions' },
          h('button', { type: 'button', class: 'btn btn-primary btn-large', text: 'เปิดไฟล์ข้อมูล (' + info.fileName + ')',
            onclick: wrap(async () => { if (!(await WDStorage.grantPermission())) throw new Error('ไม่ได้รับอนุญาต'); }) }),
          h('button', { type: 'button', class: 'btn', text: 'เลือกไฟล์อื่น', onclick: wrap(() => WDStorage.openFile()) })),
      ];
    } else if (info.state === 'error') {
      body = [
        h('p', { class: 'lead', text: 'เปิดไฟล์ข้อมูลไม่สำเร็จ' }),
        h('p', { text: info.message }),
        h('div', { class: 'welcome-actions' },
          h('button', { type: 'button', class: 'btn btn-primary', text: 'เลือกไฟล์ข้อมูลอื่น', onclick: wrap(() => WDStorage.openFile()) })),
      ];
    } else {
      body = [
        h('p', { class: 'lead', text: 'เริ่มจากเลือกที่เก็บข้อมูล บันทึกทั้งหมดจะอยู่ในไฟล์เดียวนี้' }),
        h('div', { class: 'welcome-actions' },
          h('button', { type: 'button', class: 'btn btn-primary btn-large', text: 'สร้างไฟล์ข้อมูลใหม่', onclick: wrap(() => WDStorage.createFile()) }),
          h('button', { type: 'button', class: 'btn btn-large', text: 'เปิดไฟล์ข้อมูลที่มีอยู่', onclick: wrap(() => WDStorage.openFile()) })),
        h('ul', { class: 'tips' },
          h('li', { text: 'แนะนำให้เก็บไฟล์ไว้ในโฟลเดอร์ Google Drive เพื่อเปิดได้ทั้ง Mac และ Windows' }),
          h('li', { text: 'บนเครื่องที่สอง ให้กด "เปิดไฟล์ข้อมูลที่มีอยู่" แล้วเลือกไฟล์เดิมใน Drive' }),
          h('li', { text: 'ถ้าเห็นไฟล์ชื่อมี (1) ซ้ำใน Drive แปลว่าแก้พร้อมกันสองเครื่อง ให้เลือกไฟล์ที่ใหม่กว่า' })),
      ];
    }
    clear(root).appendChild(h('main', { class: 'welcome container' },
      h('section', { class: 'sheet welcome-sheet' },
        h('h1', { text: 'บันทึกการฝึกงาน' }), body, err)));
  }

  // ---------- settings tab
  function render(main) {
    const { state } = WDApp;
    const holSection = h('div', { class: 'drawer-body' });
    const backupSection = h('div', { class: 'drawer-body' });
    const tplSection = h('div', { class: 'drawer-body' });
    // a toolbox: each group is a drawer with a handle; open ones slide out, the choice is remembered on this machine
    clear(main).appendChild(h('div', { class: 'settings-layout toolbox' },
      h('div', {},
        drawer('internship', 'ช่วงฝึกงาน', 'วันเริ่ม วันจบ ชั่วโมงเป้าหมาย และสถานีกลางทาง', internshipBlock()),
        drawer('templates', 'แม่แบบบันทึก', 'เพิ่ม แก้ไข หรือปรับโครงบันทึกที่ใช้บ่อย', tplSection),
        drawer('file', 'ไฟล์ข้อมูล', 'ไฟล์ที่ใช้อยู่และการซิงก์', fileBlock()),
        drawer('backup', 'สำรองข้อมูล', 'สำเนาอัตโนมัติและนำเข้า', backupSection)),
      drawer('holidays', 'วันหยุด', 'วันหยุดราชการและวันหยุดบริษัท', holSection)));
    renderTemplates(tplSection);
    renderBackups(backupSection);
    renderHolidays(holSection, state.viewMonth.y);
  }

  function renderTemplates(box, editingId = null) {
    const M = WDModel;
    const list = M.getTemplates(WDApp.state.data);
    const saveAll = (next) => {
      WDApp.mutate((d) => { d.settings.templates = next.map(M.normalizeTemplate); });
    };
    let formEl = null;
    if (editingId !== null) {
      const existing = editingId === '__new__' ? null : list.find((t) => t.id === editingId);
      const nameInput = h('input', { name: 'tname', required: true, autocomplete: 'off', value: existing ? existing.name : '', placeholder: 'เช่น รีวิว PR, Deploy…' });
      const hintInput = h('input', { name: 'thint', autocomplete: 'off', value: existing ? existing.hint : '', placeholder: 'คำอธิบายสั้น ๆ…' });
      const editorHost = h('div', { class: 'tpl-editor-host' });
      const editor = WDEditor.create(editorHost, {
        html: existing ? existing.html : '<h3>หัวข้อ</h3><ul><li data-check="0"><br></li></ul>',
        label: 'เนื้อหาแม่แบบ',
        placeholder: 'จัดรูปแบบหัวข้อ ลิสต์ เช็กลิสต์ หรือบล็อกโค้ดไว้ใช้ซ้ำ…',
      });
      formEl = h('form', { class: 'tpl-form', onsubmit: (e) => {
        e.preventDefault();
        const name = nameInput.value.trim();
        if (!name) { nameInput.focus(); return; }
        const entry = M.normalizeTemplate({ id: existing ? existing.id : M.newId('tpl'), name, hint: hintInput.value.trim(), html: editor.getHtml() });
        const next = existing ? list.map((x) => (x.id === existing.id ? entry : x)) : list.concat([entry]);
        saveAll(next);
        WDApp.toast(existing ? 'บันทึกการแก้ไขแม่แบบแล้ว' : 'เพิ่มแม่แบบ "' + name + '" แล้ว');
        renderTemplates(box, null);
      } },
      h('p', { class: 'label', text: existing ? 'แก้ไขแม่แบบ: ' + existing.name : 'สร้างแม่แบบใหม่' }),
      h('div', { class: 'tpl-form-grid' },
        h('label', { class: 'field' }, h('span', { text: 'ชื่อแม่แบบ' }), nameInput),
        h('label', { class: 'field' }, h('span', { text: 'คำอธิบายสั้น (ไม่บังคับ)' }), hintInput)),
      h('div', { class: 'field' }, h('span', { text: 'โครงสร้างบันทึก' }), editorHost),
      h('div', { class: 'row-actions' },
        h('button', { type: 'submit', class: 'btn btn-primary btn-small', text: 'บันทึกแม่แบบ' }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'ยกเลิก', onclick: () => renderTemplates(box, null) })));
    }
    const items = list.map((t) => h('li', { class: 'tpl-row' },
      h('div', { class: 'tpl-row-info' },
        h('b', { text: t.name }),
        t.hint ? h('span', { class: 'muted small', text: t.hint }) : null),
      h('div', { class: 'tpl-row-actions' },
        h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'แก้ไข', onclick: () => renderTemplates(box, t.id) }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-small btn-danger', text: 'ลบ', onclick: async () => {
          const ok = await WDApp.confirmDialog({ title: 'ลบแม่แบบ', message: 'ลบแม่แบบ "' + t.name + '" ออกจากรายการ?', confirmLabel: 'ลบ', danger: true });
          if (!ok) return;
          saveAll(list.filter((x) => x.id !== t.id));
          WDApp.toast('ลบแม่แบบแล้ว');
          renderTemplates(box, null);
        } }))));
    fill(box,
      h('p', { class: 'muted small', text: 'แม่แบบจะปรากฏในปุ่ม "แม่แบบ" ของช่องจดบันทึกประจำวัน รองรับหัวข้อ เช็กลิสต์ และบล็อกโค้ด' }),
      items.length ? h('ul', { class: 'plain-list tpl-manage-list' }, items) : h('p', { class: 'empty', text: 'ยังไม่มีแม่แบบ กดเพิ่มด้านล่างหรือรีเซ็ตค่าเริ่มต้น' }),
      formEl,
      editingId === null ? h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn btn-primary btn-small', text: '+ เพิ่มแม่แบบ', onclick: () => renderTemplates(box, '__new__') }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'รีเซ็ตค่าเริ่มต้น', onclick: async () => {
          const ok = await WDApp.confirmDialog({ title: 'รีเซ็ตแม่แบบ', message: 'คืนค่าแม่แบบทั้ง 4 ชุดเริ่มต้น (Standup, สรุปงาน, ประชุม, แก้บัค)?', confirmLabel: 'รีเซ็ต' });
          if (!ok) return;
          WDApp.mutate((d) => { delete d.settings.templates; });
          WDApp.toast('คืนค่าแม่แบบเริ่มต้นแล้ว');
          renderTemplates(box, null);
        } })) : null);
  }

  const DRAWER_KEY = 'wd-drawers';
  function readShutDrawers() {
    try { const raw = JSON.parse(localStorage.getItem(DRAWER_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch (e) { return []; }
  }
  function drawer(id, title, hint, body) {
    const el = h('details', { class: 'drawer sheet', open: !readShutDrawers().includes(id), dataset: { id } },
      h('summary', { class: 'drawer-front' },
        h('span', { class: 'drawer-handle', 'aria-hidden': 'true' }),
        h('span', { class: 'drawer-title' }, h('b', { text: title }), h('span', { class: 'muted small', text: hint }))),
      body);
    el.addEventListener('toggle', () => {
      const now = new Set(readShutDrawers());
      if (el.open) now.delete(id); else now.add(id);
      try { localStorage.setItem(DRAWER_KEY, JSON.stringify([...now])); } catch (e) { /* private mode */ }
      if (el.open) WDDom.replay(el, 'is-sliding', 500);
    });
    return el;
  }

  // the internship's first and last day feed the rail on the calendar and the Wrapped recap
  function internshipBlock() {
    const s = WDApp.state.data.settings.internship || {};
    const save = (patch) => WDApp.mutate((d) => { d.settings.internship = Object.assign({ start: '', end: '', milestones: [] }, d.settings.internship || {}, patch); });
    const ms = (s.milestones || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const form = h('form', { class: 'quick-add', onsubmit: (e) => {
      e.preventDefault();
      const f = e.target;
      if (!f.mdate.value || !f.mlabel.value.trim()) return;
      save({ milestones: ms.concat([{ date: f.mdate.value, label: f.mlabel.value.trim() }]) });
      WDApp.toast('เพิ่มสถานีแล้ว');
      WDApp.render();
    } },
    h('div', { class: 'field' }, h('span', { text: 'วันที่' }), WDDatePicker.field({ name: 'mdate', label: 'วันที่ของสถานี' })),
    h('label', { class: 'field field-wide' }, h('span', { text: 'ชื่อสถานี' }), h('input', { name: 'mlabel', placeholder: 'เช่น นำเสนองานกลางภาค' })),
    h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'btn', text: 'เพิ่มสถานี' })));
    const hrs = WDInsights.totalInternshipHours(WDApp.state.data, s.start, s.end);
    return h('div', { class: 'drawer-body' },
      h('div', { class: 'row-actions' },
        h('div', { class: 'field' }, h('span', { text: 'วันแรก' }), WDDatePicker.field({ name: 'istart', value: s.start || '', label: 'วันแรกของการฝึกงาน', onChange: (v) => { save({ start: v || '' }); WDApp.render(); } })),
        h('div', { class: 'field' }, h('span', { text: 'วันสุดท้าย' }), WDDatePicker.field({ name: 'iend', value: s.end || '', label: 'วันสุดท้ายของการฝึกงาน', onChange: (v) => { save({ end: v || '' }); WDApp.render(); } }))),
      h('div', { class: 'row-actions' },
        h('label', { class: 'field' }, h('span', { text: 'ชั่วโมงเป้าหมาย (ชม.)' }),
          h('input', { type: 'number', min: '0', max: '5000', step: '8', class: 'num', value: s.targetHours ? String(s.targetHours) : '', placeholder: 'เช่น 480…',
            onchange: (e) => { save({ targetHours: Math.max(0, Number(e.target.value) || 0) }); WDApp.render(); } })),
        h('label', { class: 'field' }, h('span', { text: 'พักเที่ยงเริ่มต้น (นาที)' }),
          h('input', { type: 'number', min: '0', max: '240', step: '15', class: 'num', value: String(s.defaultBreakMins ?? 60),
            onchange: (e) => { save({ defaultBreakMins: Math.max(0, Math.min(240, Number(e.target.value) || 0)) }); WDApp.toast('บันทึกเวลาพักเริ่มต้นแล้ว'); } }))),
      (hrs.totalMins > 0 || hrs.targetHours > 0) ? h('p', { class: 'muted small num',
        text: 'ชั่วโมงที่บันทึกแล้ว: ' + WDInsights.formatDuration(hrs.totalMins) + (hrs.targetHours > 0 ? ' / ' + hrs.targetHours + ' ชม. (' + Math.round(hrs.pct) + '%)' : '') }) : null,
      s.start && s.end && s.end < s.start ? h('p', { class: 'form-error', text: 'วันสุดท้ายอยู่ก่อนวันแรก' }) : null,
      ms.length ? h('ul', { class: 'plain-list station-list' }, ms.map((m) => h('li', {},
        h('span', { class: 'num', text: D.formatThai(m.date) }), h('span', { text: m.label }),
        h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'ลบ', onclick: () => { save({ milestones: ms.filter((x) => x !== m) }); WDApp.render(); } })))) : null,
      form,
      h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn', text: 'ดูสรุปฝึกงาน', onclick: () => WDExtras.openWrapped() }),
        hrs.entries.length ? h('button', { type: 'button', class: 'btn btn-quiet', text: 'ส่งออกใบลงเวลา CSV', onclick: () => {
          const blob = new Blob([WDInsights.hoursToCsv(WDApp.state.data, s.start, s.end)], { type: 'text/csv;charset=utf-8' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'work-hours-' + D.today() + '.csv';
          document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
          WDApp.toast('ดาวน์โหลดไฟล์ตารางเวลา (CSV) แล้ว');
        } }) : null));
  }

  function fileBlock() {
    const soundBtn = h('button', { type: 'button', class: 'sound-switch', role: 'switch', 'aria-checked': WDSound.isOn() ? 'true' : 'false', 'aria-label': 'เปิดเสียงเอฟเฟกต์',
      onclick: (e) => {
        const next = e.currentTarget.getAttribute('aria-checked') !== 'true';
        e.currentTarget.setAttribute('aria-checked', next ? 'true' : 'false');
        WDSound.setOn(next);
        WDApp.toast(next ? 'เปิดเสียงเอฟเฟกต์แล้ว' : 'ปิดเสียงเอฟเฟกต์แล้ว');
      } });
    return h('div', { class: 'drawer-body' },
      h('p', {}, 'กำลังใช้: ', h('strong', { text: WDStorage.fileName() || '-' })),
      h('p', { class: 'muted small', text: 'บันทึกอัตโนมัติทุกครั้งที่พิมพ์ ไม่ต้องกดเซฟ ถ้าเปิดสองเครื่องพร้อมกัน ระบบจะรวมของที่จดจากทั้งสองเครื่องให้เอง' }),
      h('div', { class: 'sound-row' },
        h('div', {}, h('strong', { text: 'เสียงเอฟเฟกต์ (Tactile Sound)' }), h('p', { class: 'muted small', text: 'เสียงติ๊ก ปั๊มตรา และฉีกกระดาษเบา ๆ (ทำงานแบบออฟไลน์ 100%)' })),
        soundBtn),
      WDStorage.isDemo() ? null : h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn', text: 'เปลี่ยนไฟล์ข้อมูล', onclick: async () => {
          try { await WDApp.flush(); await WDStorage.openFile(); location.reload(); } catch (e) { /* cancelled */ }
        } })));
  }

  async function renderBackups(box) {
    const list = await WDStorage.listBackups();
    const restore = h('select', { class: 'select', 'aria-label': 'เลือกวันที่ของสำเนา', disabled: !list.length },
      list.length ? list.map((d) => h('option', { value: d, text: D.formatThai(d, { weekday: true }) }))
        : h('option', { text: 'ยังไม่มีสำเนาอัตโนมัติ' }));
    fill(box,
      h('p', { class: 'muted small', text: 'ทุกวันที่เปิดเว็บ ระบบเก็บสำเนาไว้ในเบราว์เซอร์นี้ให้ 14 วันย้อนหลัง' }),
      h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn', text: 'ดาวน์โหลดสำเนา', onclick: () => WDStorage.downloadCopy(WDApp.state.data) }),
        h('button', { type: 'button', class: 'btn', text: 'นำเข้าจากไฟล์', onclick: async () => {
          try {
            const data = await WDStorage.importFile();
            const ok = await WDApp.confirmDialog({
              title: 'นำเข้าข้อมูลจากไฟล์',
              message: 'แทนที่ข้อมูลทั้งหมดด้วยไฟล์ที่เลือก? ข้อมูลปัจจุบันจะถูกแทนที่ทันที',
              confirmLabel: 'นำเข้าและแทนที่',
              danger: true,
            });
            if (ok) { WDApp.replaceData(data); WDApp.toast('นำเข้าข้อมูลแล้ว'); }
          } catch (e) {
            if (e && e.message !== 'ไม่ได้เลือกไฟล์') await WDApp.alertDialog({ title: 'นำเข้าไม่สำเร็จ', message: e.message || String(e) });
          }
        } })),
      h('div', { class: 'row-actions' },
        h('label', { class: 'field' }, h('span', { text: 'กู้คืนจากสำเนาอัตโนมัติ' }), restore),
        h('button', { type: 'button', class: 'btn', text: 'กู้คืน', disabled: !list.length, onclick: async () => {
          const date = restore.value;
          const ok = await WDApp.confirmDialog({
            title: 'กู้คืนสำเนาอัตโนมัติ',
            message: 'กู้คืนข้อมูลจากสำเนาวันที่ ' + D.formatThai(date) + '? ข้อมูลที่แก้ไขหลังจากวันนั้นจะหายไป',
            confirmLabel: 'กู้คืนข้อมูล',
            danger: true,
          });
          if (!ok) return;
          WDApp.replaceData(await WDStorage.readBackup(date));
          WDApp.toast('กู้คืนข้อมูลแล้ว');
        } })));
  }

  function renderHolidays(box, year) {
    const { state } = WDApp;
    const custom = state.data.settings.customHolidays;
    const start = year + '-01-01', end = year + '-12-31';
    const builtIn = WDHolidays.forRange(start, end, []);
    const shown = WDHolidays.forRange(start, end, custom);
    const dates = [...new Set(Object.keys(builtIn).concat(custom.filter((c) => c.date >= start && c.date <= end).map((c) => c.date)))].sort();
    const rows = dates.map((iso) => {
      const isBuiltIn = iso in builtIn;
      const hidden = !(iso in shown);
      const customEntry = custom.find((c) => c.date === iso && !c.removed);
      const action = isBuiltIn
        ? h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: hidden ? 'แสดง' : 'ซ่อน', onclick: () =>
          WDApp.mutate((d) => {
            d.settings.customHolidays = d.settings.customHolidays.filter((c) => !(c.date === iso && c.removed));
            if (!hidden) d.settings.customHolidays.push({ date: iso, removed: true });
          }) })
        : h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'ลบ', onclick: () =>
          WDApp.mutate((d) => { d.settings.customHolidays = d.settings.customHolidays.filter((c) => c.date !== iso); }) });
      return h('tr', { class: hidden ? 'is-hidden' : '' },
        h('td', { class: 'num', text: D.formatThai(iso, { weekday: true }) }),
        h('td', { text: hidden ? builtIn[iso] + ' (ซ่อนอยู่)' : shown[iso] }),
        h('td', { class: 'muted small', text: customEntry ? 'เพิ่มเอง' : 'ราชการ/ธนาคาร' }),
        h('td', { class: 'cell-action' }, action));
    });
    const holDatePicker = WDDatePicker.field({ name: 'date', label: 'วันที่วันหยุด', required: true, placeholder: 'เลือกวันที่…' });
    const holErr = h('p', { class: 'form-error', role: 'alert' });
    const form = h('form', { class: 'quick-add', onsubmit: (e) => {
      e.preventDefault();
      const f = e.target;
      holErr.textContent = '';
      if (!holDatePicker.value) {
        holErr.textContent = 'กรุณาเลือกวันที่วันหยุด';
        const btn = holDatePicker.querySelector('.dp-btn'); if (btn) btn.focus();
        return;
      }
      if (!f.name.value.trim()) { f.name.focus(); return; }
      const picked = holDatePicker.value;
      const pickedYear = D.parseISO(picked).getFullYear();
      WDApp.mutate((d) => {
        d.settings.customHolidays = d.settings.customHolidays.filter((c) => c.date !== picked);
        d.settings.customHolidays.push({ date: picked, name: f.name.value.trim() });
      });
      WDApp.toast('เพิ่มวันหยุดแล้ว');
      renderHolidays(box, pickedYear);
    } },
    h('div', { class: 'field' }, h('span', { text: 'วันที่' }), holDatePicker),
    h('label', { class: 'field field-wide' }, h('span', { text: 'ชื่อวันหยุด' }), h('input', { name: 'name', required: true, autocomplete: 'off', placeholder: 'เช่น หยุดบริษัท…' })),
    h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'btn btn-primary', text: 'เพิ่มวันหยุด' })),
    holErr);
    fill(box,
      h('div', { class: 'sheet-head' },
        h('h3', {}, 'ปี ', h('span', { class: 'num', text: String(D.thaiYear(year)) })),
        h('div', { class: 'cal-nav' },
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'ปีก่อน', html: '<span class="arrow" aria-hidden="true">‹</span>', onclick: () => renderHolidays(box, year - 1) }),
          h('button', { type: 'button', class: 'btn btn-quiet btn-icon', 'aria-label': 'ปีถัดไป', html: '<span class="arrow" aria-hidden="true">›</span>', onclick: () => renderHolidays(box, year + 1) }))),
      h('p', { class: 'muted small', text: 'วันหยุดใช้แสดงในปฏิทินเท่านั้น ไม่มีผลกับการนับวันเลท' }),
      rows.length ? h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['วันที่', 'ชื่อ', 'ที่มา', ''].map((t) => h('th', { scope: 'col', text: t })))),
        h('tbody', {}, rows))
        : h('p', { class: 'empty', text: 'ยังไม่มีข้อมูลวันหยุดของปีนี้ เพิ่มเองได้ด้านล่าง' }),
      form);
  }

  return { renderWelcome, render };
})();
