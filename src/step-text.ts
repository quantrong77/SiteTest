// "Bước N · <txt>" theo số bước thật của biên bản đang mở (App.stepText, js/ui/app.js): loại thiết bị không có bước
// Xuất xưởng thì các bước sau lùi một số — trang React không ghi cứng số bước.
type StepApi = { stepText?: (groupId: string, txt?: string) => string };
export function stepText(groupId: string, txt?: string): string {
  const app = (window as unknown as { App?: StepApi }).App;
  return app && app.stepText ? app.stepText(groupId, txt) : (txt || '');
}
