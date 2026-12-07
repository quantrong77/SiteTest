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
declare const __BUILD_ID__: string;

interface Window {
  LocalStore: LocalStoreApi;
  /** Mô-đun cổ điển khác (App, Schema, Evaluate, …) — chưa có kiểu */
  [name: string]: any;
}
