(() => {
  'use strict';
  const { normalizeCode, validCode, validDate, formatDate, validateData } = window.CaseTools;
  const $ = (id) => document.getElementById(id);
  const status = (text) => { $('editor-status').textContent = text; };
  let data = { version: 1, cases: [] };
  let loaded = false;
  let dirty = false;
  let selected = null;
  let editing = null;
  const current = () => data.cases.find((item) => item.code === selected);
  const changed = () => {
    dirty = true;
    $('save-state').textContent = 'Есть изменения. Скачайте обновлённый файл.';
    $('export-data').disabled = false;
  };
  const today = () => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  };
  const resetEventForm = () => {
    editing = null;
    $('event-date').value = today();
    $('event-text').value = '';
    $('event-form-heading').textContent = 'Добавить событие';
    $('save-event').textContent = 'Добавить событие';
    $('cancel-event').hidden = true;
  };
  const renderList = () => {
    const filter = normalizeCode($('case-filter').value);
    $('case-count').textContent = data.cases.length;
    $('editor-cases').replaceChildren();
    data.cases.filter((record) => record.code.includes(filter)).forEach((record) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = record.code + (record.demo ? ' · пример' : '');
      if (record.code === selected) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => { selected = record.code; resetEventForm(); renderList(); renderDetail(); });
      row.append(button);
      $('editor-cases').append(row);
    });
  };
  const renderDetail = () => {
    const record = current();
    $('editor-placeholder').hidden = !!record;
    $('editor-detail-content').hidden = !record;
    if (!record) return;
    $('detail-heading').textContent = 'Дело ' + record.code;
    $('selected-code').value = record.code;
    $('record-demo').checked = record.demo === true;
    $('editor-events').replaceChildren();
    $('no-events').hidden = record.events.length > 0;
    record.events.map((event, index) => ({ ...event, index })).sort((a, b) => b.date.localeCompare(a.date)).forEach((event) => {
      const row = document.createElement('li');
      const date = document.createElement('time');
      date.dateTime = event.date;
      date.textContent = formatDate(event.date);
      const text = document.createElement('p');
      text.textContent = event.text;
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'small-button'; edit.textContent = 'Изменить';
      edit.addEventListener('click', () => {
        editing = event.index;
        $('event-date').value = event.date; $('event-text').value = event.text;
        $('event-form-heading').textContent = 'Изменить событие'; $('save-event').textContent = 'Сохранить правку';
        $('cancel-event').hidden = false;
        $('event-text').focus();
      });
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'small-button danger-button'; remove.textContent = 'Удалить';
      remove.addEventListener('click', () => {
        if (!window.confirm('Удалить событие от ' + formatDate(event.date) + '?')) return;
        record.events.splice(event.index, 1);
        changed(); resetEventForm(); renderDetail(); status('Событие удалено из файла.');
      });
      row.append(date, text, edit, remove);
      $('editor-events').append(row);
    });
  };
  $('case-filter').addEventListener('input', renderList);
  $('cancel-event').addEventListener('click', resetEventForm);
  $('record-demo').addEventListener('change', () => {
    const record = current();
    if (!record) return;
    if ($('record-demo').checked) record.demo = true; else delete record.demo;
    changed(); renderList();
  });
  $('import-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (dirty && !window.confirm('Открыть другой файл? Нескачанные изменения будут потеряны.')) { event.target.value = ''; return; }
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Файл слишком большой. Допустимый размер — 10 МБ.');
      const imported = validateData(JSON.parse(await file.text()));
      data = imported; loaded = true; dirty = false;
      selected = data.cases[0]?.code || null;
      $('export-data').disabled = false; $('create-button').disabled = false;
      $('save-state').textContent = 'Файл открыт. Дела: ' + data.cases.length + '.';
      $('case-filter').value = '';
      resetEventForm(); renderList(); renderDetail();
      status('Файл загружен. Можно добавлять и изменять события.');
    } catch (error) { status('Не удалось открыть файл. ' + error.message); }
    event.target.value = '';
  });
  $('create-case').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!loaded) return;
    let code = normalizeCode($('new-code').value);
    if (!code) {
      const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      do {
        const bytes = new Uint8Array(8); window.crypto.getRandomValues(bytes);
        const raw = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
        code = 'FS-' + raw.slice(0, 4) + '-' + raw.slice(4);
      } while (data.cases.some((record) => record.code === code));
    }
    if (!validCode(code)) { status('Проверьте код: 6–32 латинских буквы, цифры и дефисы.'); return; }
    if (data.cases.some((record) => record.code === code)) { status('Такой код уже есть. Выберите существующее дело или введите другой код.'); return; }
    data.cases.push({ code, events: [] }); selected = code;
    $('new-code').value = ''; $('case-filter').value = '';
    changed(); resetEventForm(); renderList(); renderDetail();
    status('Дело создано. Добавьте первое событие.');
  });
  $('event-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const record = current();
    if (!record) return;
    const date = $('event-date').value;
    const text = $('event-text').value.trim();
    if (!validDate(date) || !text || text.length > 4000) { status('Укажите корректную дату и текст события до 4000 символов.'); return; }
    const updating = editing !== null;
    if (updating) record.events[editing] = { date, text }; else record.events.push({ date, text });
    changed(); resetEventForm(); renderDetail();
    status(updating ? 'Событие изменено. Скачайте обновлённый файл.' : 'Событие добавлено. Скачайте обновлённый файл.');
  });
  $('delete-case').addEventListener('click', () => {
    const record = current();
    if (!record || !window.confirm('Удалить дело ' + record.code + ' и все его события из файла?')) return;
    data.cases = data.cases.filter((item) => item.code !== record.code);
    selected = data.cases[0]?.code || null;
    changed(); resetEventForm(); renderList(); renderDetail(); status('Дело удалено из файла.');
  });
  $('copy-code').addEventListener('click', async () => {
    if (!current()) return;
    try { await navigator.clipboard.writeText(current().code); status('Код скопирован.'); }
    catch (error) { $('selected-code').focus(); $('selected-code').select(); status('Код выделен. Нажмите Ctrl+C, чтобы скопировать.'); }
  });
  $('export-data').addEventListener('click', () => {
    if (!loaded) return;
    try {
      const valid = validateData(data);
      const blob = new Blob([JSON.stringify(valid, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = 'case-data.json';
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      dirty = false;
      $('save-state').textContent = 'Файл подготовлен к скачиванию. Замените case-data.json на сайте.';
      status('После скачивания загрузите case-data.json в репозиторий сайта. Имя файла должно быть именно case-data.json.');
    } catch (error) { status(error.message); }
  });
  window.addEventListener('beforeunload', (event) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
})();
