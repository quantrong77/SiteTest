// Bước 8 · Báo cáo đánh giá tại hiện trường (C105): nhập người lập / người duyệt, kiến nghị; xem trước đúng nội dung sẽ xuất.
// Nội dung dựng ở lớp nghiệp vụ (SiteReport.build, js/domain/site-report.js) — trang xem trước và tệp .docx dùng chung danh sách khối.
// Xuất: nút data-act="siteReport" (app.js dựng BBTN như Xuất BBTN rồi chèn báo cáo vào đầu tệp).
import { useEffect, useMemo, useRef, useState } from 'react';
import { PageIcon } from '../nav-icons';
import { stepText } from '../step-text';

type Block =
  | { type: 'p'; text: string; bold?: boolean; italic?: boolean; size?: number; align?: string }
  | { type: 'table'; head: string[]; rows: string[][]; left?: number[] }
  | { type: 'sign'; left: { title: string; name: string }; right: { title: string; name: string; place?: string } };

export interface SiteReportInput {
  recommend?: string; preparer?: string; approver?: string;
  [k: string]: unknown;
}
export interface SiteReportPageProps {
  input: SiteReportInput;
  /** tổ 3 MBA một pha xuất BBTN tách pha: báo cáo cần BBTN chung */
  separate: boolean;
  /** kết luận đang lấy từ gợi ý tự động (chưa điền ở Σ) */
  usingAuto: boolean;
  onField: (key: 'recommend' | 'preparer' | 'approver', value: string) => void;
}

interface SiteReportApi { build(x: SiteReportInput): { title: string; blocks: Block[] } }
const api = () => (window as unknown as { SiteReport?: SiteReportApi }).SiteReport;

function Preview({ blocks }: { blocks: Block[] }) {
  return (
    <div className="sr-paper">
      {blocks.map((b, i) => {
        if (b.type === 'p') {
          const cls = [b.bold && 'b', b.italic && 'i', b.align === 'center' && 'c', b.size && b.size >= 12 && 'h'].filter(Boolean).join(' ');
          return <p key={i} className={cls}>{b.text}</p>;
        }
        if (b.type === 'table') {
          return (
            <table key={i} className="sr-table">
              <thead><tr>{b.head.map((t, k) => <th key={k}>{t}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((t, k) => <td key={k} className={b.left && b.left.includes(k) ? '' : 'c'}>{t}</td>)}</tr>)}</tbody>
            </table>
          );
        }
        return (
          <div key={i} className="sr-sign">
            <div><p className="i">&nbsp;</p><p className="b">{b.left.title}</p><p className="i small">(Ký, ghi rõ họ tên)</p><p className="b sr-name">{b.left.name || ' '}</p></div>
            <div><p className="i">{b.right.place}</p><p className="b">{b.right.title}</p><p className="i small">(Ký, ghi rõ họ tên)</p><p className="b sr-name">{b.right.name || ' '}</p></div>
          </div>
        );
      })}
    </div>
  );
}

export function SiteReportPage({ input, separate, usingAuto, onField }: SiteReportPageProps) {
  const [f, setF] = useState({ recommend: input.recommend || '', preparer: input.preparer || '', approver: input.approver || '' });
  // lưu vào biên bản sau khi ngừng gõ (trang có thể được vẽ lại khi lịch sử CSDL tải xong) và khi rời ô
  const timers = useRef<Record<string, number>>({});
  useEffect(() => () => Object.values(timers.current).forEach(t => window.clearTimeout(t)), []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    const val = e.target.value;
    setF(x => ({ ...x, [k]: val }));
    window.clearTimeout(timers.current[k]);
    timers.current[k] = window.setTimeout(() => onField(k, val), 400);
  };
  const save = (k: keyof typeof f) => () => { window.clearTimeout(timers.current[k]); onField(k, f[k]); };
  const built = useMemo(() => { const A = api(); return A ? A.build({ ...input, ...f }) : null; }, [input, f]);

  return (
    <>
      <div className="panel-head ph">
        <PageIcon page="siteReport" />
        <div className="ph-title"><h2>Báo cáo đánh giá tại hiện trường</h2><span className="en">{stepText('f8', 'một tệp .docx: báo cáo + BBTN (phụ lục)')}</span></div>
      </div>
      <p className="hint-text">
        Báo cáo tổng hợp từ biên bản đang lập: thông tin thiết bị, điều kiện so sánh, đánh giá theo tiêu chuẩn (bước 6), xu hướng (bước 7),
        kết luận và kiến nghị. BBTN đầy đủ (như nút Xuất BBTN) nối ngay sau, sang trang mới, đánh số trang lại từ 1.
      </p>
      {separate && <div className="callout warn">Biên bản đang xuất BBTN tách từng pha — báo cáo hiện trường cần BBTN chung 3 pha (chọn ở bước 3 · KT).</div>}
      {usingAuto && <div className="callout">Kết luận đang lấy theo gợi ý tự động. Sửa kết luận ở <button type="button" className="btn small" data-nav="summary">{stepText('f6', 'Tổng hợp & kết luận')} ›</button></div>}
      <div className="fields sr-fields">
        <label className="field"><span>Người lập (ký bên phải)</span><input value={f.preparer} onChange={set('preparer')} onBlur={save('preparer')} placeholder="Họ và tên" /></label>
        <label className="field"><span>Người duyệt (ký bên trái)</span><input value={f.approver} onChange={set('approver')} onBlur={save('approver')} placeholder="Họ và tên" /></label>
        <label className="field sr-wide"><span>Kiến nghị (thêm vào mục 5)</span><textarea rows={3} value={f.recommend} onChange={set('recommend')} onBlur={save('recommend')} placeholder="vd: Theo dõi R60 ở lần thí nghiệm định kỳ tới; đo lại tgδ sứ pha B khi trời khô." /></label>
      </div>
      <div className="row-actions">
        <button type="button" className="btn primary" data-act="siteReport" disabled={separate}>Xuất báo cáo + BBTN .docx</button>
        <button type="button" className="btn" data-act="docx">Chỉ xuất BBTN .docx</button>
      </div>
      <h3>Xem trước</h3>
      {built ? <Preview blocks={built.blocks} /> : <div className="empty">Chưa nạp mô-đun báo cáo.</div>}
    </>
  );
}
