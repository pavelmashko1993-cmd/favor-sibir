(() => {
  'use strict';
  const { normalizeCode, validCode, validateData, formatDate, sortedEvents } = window.CaseTools;
  const form = document.getElementById('case-form');
  const input = document.getElementById('case-code');
  const button = document.getElementById('case-submit');
  const message = document.getElementById('case-message');
  const result = document.getElementById('case-result');
  const timeline = document.getElementById('case-timeline');
  const title = document.getElementById('case-result-title');
  let requestId = 0;
  let controller;

  const clearResult = () => {
    requestId += 1;
    if (controller) controller.abort();
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = 'Посмотреть дело';
    result.hidden = true;
    timeline.replaceChildren();
    document.getElementById('result-code').textContent = '';
    message.textContent = '';
    input.removeAttribute('aria-invalid');
  };
  input.addEventListener('input', clearResult);
  document.getElementById('case-reset').addEventListener('click', () => {
    clearResult();
    input.value = '';
    history.replaceState(null, '', location.pathname + location.search);
    input.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearResult();
    const code = normalizeCode(input.value);
    input.value = code;
    if (!validCode(code)) {
      input.setAttribute('aria-invalid', 'true');
      message.textContent = code ? 'Проверьте код: от 6 до 32 латинских букв, цифр или дефисов.' : 'Введите код, который вам передал юрист.';
      input.focus();
      return;
    }
    const current = requestId;
    const abortController = new AbortController();
    controller = abortController;
    const timeout = window.setTimeout(() => abortController.abort(), 15000);
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Ищем дело…';
    message.textContent = '';
    try {
      const raw = await window.FavorCaseBackend.rpc('favor_portal_lookup', {p_code: code}, false, abortController.signal);
      if (current !== requestId) return;
      const record = raw ? validateData({version:1,cases:[raw]}).cases[0] : null;
      if (!record) {
        input.setAttribute('aria-invalid', 'true');
        message.textContent = 'Дело с таким кодом не найдено. Проверьте код или уточните его у юриста.';
        return;
      }
      const events = sortedEvents(record.events);
      const fragment = document.createDocumentFragment();
      events.forEach((item) => {
        const row = document.createElement('li');
        row.className = 'case-event';
        const date = document.createElement('time');
        date.dateTime = item.date;
        date.textContent = formatDate(item.date);
        const text = document.createElement('p');
        text.textContent = item.text;
        row.append(date, text);
        fragment.append(row);
      });
      timeline.replaceChildren(fragment);
      document.getElementById('result-code').textContent = 'Код дела: ' + code;
      document.getElementById('case-empty').hidden = events.length > 0;
      document.getElementById('case-demo').hidden = record.demo !== true;
      result.querySelector('.timeline-note').hidden = events.length === 0;
      result.hidden = false;
      message.textContent = events.length ? 'События по делу загружены.' : 'Дело найдено.';
      title.focus({ preventScroll: true });
      result.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    } catch (error) {
      if (current !== requestId) return;
      message.textContent = 'Не удалось загрузить события. Попробуйте ещё раз или свяжитесь с юристом.';
    } finally {
      window.clearTimeout(timeout);
      if (current === requestId) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        button.textContent = 'Посмотреть дело';
      }
    }
  });
  const initialCode = new URLSearchParams(location.hash.slice(1)).get('code');
  if (initialCode && validCode(normalizeCode(initialCode))) { input.value = normalizeCode(initialCode); form.requestSubmit(); }
})();
