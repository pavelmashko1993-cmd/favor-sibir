/* Shared validation for the client page and the offline event editor. */
(() => {
  'use strict';
  const normalizeCode = (value) => String(value || '').normalize('NFKC').trim().toUpperCase()
    .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s/g, '');
  const validCode = (code) => /^[A-Z0-9][A-Z0-9-]{5,31}$/.test(code);
  const validDate = (date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(date + 'T12:00:00Z');
    return date.slice(0,4) !== '0000' && !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
  };
  const formatDate = (date) => date.split('-').reverse().join('.');
  const validateData = (data) => {
    if (!data || data.version !== 1 || !Array.isArray(data.cases)) throw new Error('Неверный формат файла: ожидается version: 1 и список cases.');
    const codes = new Set();
    const cases = data.cases.map((record) => {
      if (!record || typeof record.code !== 'string' || !Array.isArray(record.events)) throw new Error('У каждого дела должны быть код и список событий.');
      const code = normalizeCode(record.code);
      if (!validCode(code)) throw new Error('Код должен содержать от 6 до 32 латинских букв, цифр или дефисов.');
      if (codes.has(code)) throw new Error('В файле повторяется код: ' + code);
      codes.add(code);
      const events = record.events.map((event) => {
        if (!event || typeof event.date !== 'string' || !validDate(event.date) || typeof event.text !== 'string' || !event.text.trim() || event.text.trim().length > 4000) throw new Error('У события должна быть корректная дата и текст от 1 до 4000 символов.');
        return { date: event.date, text: event.text.trim() };
      });
      return { code, ...(record.demo === true ? { demo: true } : {}), ...(record.archived === true ? { archived: true } : {}), events };
    });
    return { version: 1, cases };
  };
  const sortedEvents = (events) => events.slice().sort((a, b) => b.date.localeCompare(a.date));
  window.CaseTools = Object.freeze({ normalizeCode, validCode, validDate, formatDate, validateData, sortedEvents });
})();
