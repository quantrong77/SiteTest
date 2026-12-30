// Kiểu cho các mô-đun cổ điển gắn vào window (js/domain, js/data, js/ui). Bổ sung dần khi chuyển từng mô-đun sang TypeScript;
// mô-đun chưa khai báo kiểu thì là any.

interface LocalStoreApi {
  get(key: string): string | null;
  set(key: string, value: string | null): boolean;
  remove(key: string): boolean;
  getJSON<T>(key: string, fallback: T): T;
  setJSON(key: string, value: unknown): boolean;
}

declare var LocalStore: LocalStoreApi;
/** js/domain/common.js — phần dùng ở các tệp có kiểm tra kiểu */
declare var Common: { ST_TEXT: Record<string, string>; KIND_NAME: Record<string, string>; vnDate(d: unknown): string; [name: string]: any };
declare const __BUILD_ID__: string;

interface Window {
  LocalStore: LocalStoreApi;
  /** Mô-đun cổ điển khác (App, Schema, Evaluate, …) — chưa có kiểu */
  [name: string]: any;
}

/** Danh sách script cổ điển cần nạp (tools/legacy-bundle.mjs): dev = từng file, build = gói có mã băm */
declare module 'virtual:legacy-scripts' {
  const scripts: { path: string; versioned: boolean; optional: boolean; lazy?: string }[];
  export default scripts;
}
