// @ts-check
// Kho lưu cục bộ trên trình duyệt (localStorage) — nơi duy nhất trong js/ đọc / ghi localStorage.
// Trình duyệt có thể chặn lưu trữ hoặc đầy bộ nhớ: mọi hàm đều bọc try/catch, đọc lỗi trả giá trị mặc định,
// ghi lỗi trả false (app vẫn chạy, chỉ không nhớ). Khóa giữ nguyên như trước (bbtn-mba.*) để biên bản / cài đặt cũ vẫn đọc được.
(function () {
  'use strict';
  /** @returns {Storage | null} */
  const ls = () => { try { return window.localStorage; } catch (e) { return null; } };

  /** Đọc chuỗi; không có hoặc lỗi → null
   * @param {string} key @returns {string | null} */
  function get(key) {
    try { const s = ls(); return s ? s.getItem(key) : null; } catch (e) { return null; }
  }
  /** Ghi chuỗi; value null → xóa khóa
   * @param {string} key @param {string | null} value @returns {boolean} */
  function set(key, value) {
    try {
      const s = ls();
      if (!s) return false;
      if (value === null || value === undefined) s.removeItem(key); else s.setItem(key, String(value));
      return true;
    } catch (e) { return false; }
  }
  /** @param {string} key @returns {boolean} */
  const remove = key => set(key, null);

  /** Đọc JSON; không có, hỏng hoặc null → fallback
   * @template T @param {string} key @param {T} fallback @returns {T} */
  function getJSON(key, fallback) {
    const raw = get(key);
    if (raw === null || raw === '') return fallback;
    try { const v = JSON.parse(raw); return v === null || v === undefined ? fallback : v; } catch (e) { return fallback; }
  }
  /** @param {string} key @param {unknown} value @returns {boolean} */
  function setJSON(key, value) {
    try { return set(key, JSON.stringify(value)); } catch (e) { return false; }
  }

  window.LocalStore = { get, set, remove, getJSON, setJSON };
})();
