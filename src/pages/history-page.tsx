// Bước 2 · Lịch sử thí nghiệm (C105): các lần thí nghiệm trước của thiết bị trong biên bản, theo phiên (ngày, loại,
// hạng mục, số giá trị); lần nào là mốc khởi đầu, lần nào là lần trước. Chỉ hiển thị — dữ liệu do app.js truyền vào
// (lịch sử đã tải cho xu hướng tại ô: TrendInlineUI.history()).
import { PageIcon } from '../nav-icons';

export interface HistoryRow {
  session_id?: string;
  test_date?: string;
  kind?: string;
  item?: string;
  /** lần thí nghiệm sau sửa chữa lấy làm giá trị khởi đầu mới ('ALL' hoặc nhóm hạng mục) */
  baseline_reset?: string | null;
}

export interface HistoryPageProps {
  serial: string;
  /** ngày thí nghiệm của biên bản (yyyy-mm-dd hoặc dd/mm/yyyy) — lần sau ngày này không phải "lần trước" */
  date: string;
  rows: HistoryRow[];
  loggedIn: boolean;
  /** mốc khởi đầu của danh sách cũ → mới — quy tắc chung TrendInline.baseOf */
  baseOf: (list: Session[], isReset: (s: Session) => boolean) => Session | undefined;
  /** phiên CSDL của biên bản đang mở (đã lưu) — không tính là lần trước */
  sessionId?: string | null;
  /** đang tải lịch sử từ CSDL */
  loading?: boolean;
  /** không tải được từ CSDL (đang dùng bản lưu tạm trên máy) — States.explain */
  loadError?: { title: string; hint: string; raw: string } | null;
}

const KIND: Record<string, string> = {
  FAT: 'Xuất xưởng', SAT: 'Sau lắp đặt', PERIODIC: 'Định kỳ', AFTER_REPAIR: 'Sau sửa chữa', ABNORMAL: 'Bất thường', SPARE: 'Dự phòng',
};
const ITEM: Record<string, string> = {
  NOLOAD: 'Không tải', IR: 'Cách điện', BUSHING: 'Sứ', BUSHING_AC: 'Thử AC sứ', TGD: 'tgδ', WTGD: 'tgδ cuộn dây', DCR: 'R một chiều',
  RATIO: 'Tỷ số biến', OLTC: 'OLTC', MOISTURE: 'Độ ẩm', BCT: 'CT chân sứ', BCT_DCR: 'CT chân sứ', BCT_EXC: 'CT chân sứ', BCT_IR: 'CT chân sứ', BCT_RATIO: 'CT chân sứ',
};

export interface Session { key: string; date: string; kind: string; items: string[]; n: number; reset: string }

/** Gom dòng đo theo phiên, cũ → mới */
export function groupSessions(rows: HistoryRow[]): Session[] {
  const by = new Map<string, Session & { set: Set<string> }>();
  rows.forEach(r => {
    const key = r.session_id || r.test_date || '';
    if (!key) return;
    let s = by.get(key);
    if (!s) { s = { key, date: String(r.test_date || ''), kind: String(r.kind || ''), items: [], n: 0, reset: String(r.baseline_reset || ''), set: new Set() }; by.set(key, s); }
    s.n++;
    const it = ITEM[String(r.item || '')] || String(r.item || '');
    if (it) s.set.add(it);
  });
  return [...by.values()].map(({ set, ...s }) => ({ ...s, items: [...set] })).sort((a, b) => a.date.localeCompare(b.date));
}

const iso = (d: string) => {
  const m = String(d || '').trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : String(d || '').slice(0, 10);
};
const vn = (d: string) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : d; };

export function HistoryPage({ serial, date, rows, loggedIn, baseOf, sessionId, loading, loadError }: HistoryPageProps) {
  const until = iso(date);
  // cùng điều kiện với TrendInline.series: bỏ phiên đang mở, chỉ lần đo trước ngày thí nghiệm
  const all = groupSessions(rows).filter(s => !sessionId || s.key !== sessionId);
  const before = all.filter(s => !until || !s.date || s.date < until);
  const after = all.length - before.length;
  // mốc khởi đầu cùng thứ tự với xu hướng (TrendInline.series): lần sau sửa chữa lấy làm khởi đầu mới → xuất xưởng → sau lắp đặt → lần sớm nhất.
  // Mốc thực tế từng đại lượng có thể khác nếu lần đó không đo đại lượng ấy (xem ô xu hướng).
  const base = baseOf(before, s => !!s.reset);
  const prev = before[before.length - 1];

  return (
    <>
      <div className="panel-head ph">
        <PageIcon page="history" />
        <div className="ph-title"><h2>Lịch sử thí nghiệm</h2><span className="en">{serial ? `S/N ${serial}` : 'Test history'}</span></div>
      </div>
      {!serial ? (
        <div className="callout warn">
          Biên bản chưa có số chế tạo — chọn thiết bị ở bước 3 để xem lịch sử.{' '}
          <button type="button" className="btn small" data-act="setupStep" data-step="device">Chọn thiết bị</button>
        </div>
      ) : !before.length && loading ? (
        <div className="empty state-loading" role="status" aria-live="polite"><span className="spin" aria-hidden="true" /><span>Đang tải lịch sử thí nghiệm…</span></div>
      ) : !before.length && loadError ? (
        <LoadError error={loadError} />
      ) : !before.length ? (
        <div className="callout warn">
          {loggedIn
            ? 'Chưa có lần thí nghiệm trước của máy này trong CSDL. Đưa BBTN cũ vào để có xu hướng.'
            : 'Chưa tải được lịch sử: cần đăng nhập CSDL.'}{' '}
          <button type="button" className="btn small" data-nav={loggedIn ? 'importReport' : 'db'}>{loggedIn ? 'Nhập BBTN cũ' : 'Đăng nhập CSDL'}</button>
        </div>
      ) : (
        <>
          {loadError && <LoadError error={loadError} cached />}
          <p className="hint-text">
            {before.length} lần thí nghiệm trước ngày thí nghiệm của biên bản{after ? ` (bỏ ${after} lần sau ngày này)` : ''}. Xu hướng so với
            <b> mốc khởi đầu</b> và <b>lần trước</b>; mốc khởi đầu ưu tiên lần sau sửa chữa được chọn làm khởi đầu mới, rồi xuất xưởng, sau lắp đặt, lần sớm nhất. Từng đại lượng có thể có mốc khác nếu lần đó không đo đại lượng ấy.
          </p>
          <div className="grid-wrap">
            <table className="ftable history-table">
              <thead>
                <tr><th>Ngày</th><th>Loại</th><th>Hạng mục có số liệu</th><th className="num">Số giá trị</th><th>Vai trò khi so sánh</th></tr>
              </thead>
              <tbody>
                {before.map(s => (
                  <tr key={s.key}>
                    <td>{vn(s.date)}</td>
                    <td>{KIND[s.kind] || s.kind || '—'}</td>
                    <td>{s.items.join(', ')}</td>
                    <td className="num">{s.n}</td>
                    <td>
                      {s === base && <span className="badge st-info">Khởi đầu</span>}{' '}
                      {s === prev && <span className="badge st-none">Lần trước</span>}
                      {s.reset && <span className="badge st-warn" title="Lần sau sửa chữa được chọn làm giá trị khởi đầu mới">Khởi đầu mới sau sửa chữa ({s.reset === 'ALL' ? 'mọi hạng mục' : s.reset})</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="row-actions">
        <button type="button" className="btn" data-nav="importReport">Nhập BBTN cũ</button>
        <button type="button" className="btn" data-nav="db">Biên bản đã lưu</button>
        <button type="button" className="btn" data-nav="trend">Xem xu hướng</button>
      </div>
    </>
  );
}

// Không tải được lịch sử từ CSDL: nói rõ lý do, việc nên làm, nút Thử lại (data-state-retry → js/ui/states.js)
function LoadError({ error, cached }: { error: NonNullable<HistoryPageProps['loadError']>; cached?: boolean }) {
  const what = cached ? 'Chưa tải được lịch sử mới nhất từ CSDL' : 'Không tải được lịch sử thí nghiệm';
  return (
    <div className="callout warn state-error" role="alert">
      <div className="state-msg">
        <b>{what}{error.title ? `: ${error.title.toLocaleLowerCase('vi')}` : ''}.</b>{' '}
        <span>{cached ? 'Bảng dưới là bản lưu tạm trên máy này, có thể thiếu lần mới. ' : ''}{error.hint}</span>
      </div>
      <div className="row-actions"><button type="button" className="btn small primary" data-state-retry="history">Thử lại</button></div>
      {error.raw && error.raw !== error.title && (
        <details className="state-detail"><summary>Chi tiết lỗi</summary><code>{error.raw}</code></details>
      )}
    </div>
  );
}
