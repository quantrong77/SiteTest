// Bước 5 · Đối chiếu số liệu (C105): mỗi đại lượng đo lần này cạnh xuất xưởng (XX), mốc khởi đầu, lần trước và % lệch.
// Dữ liệu dựng ở lớp nghiệp vụ (Compare.table, js/domain/compare.js); trang chỉ lọc và hiển thị.
import { useMemo, useState } from 'react';
import { PageIcon } from '../nav-icons';
import { stepText } from '../step-text';

export interface ComparePoint { value: number; kind: string; date: string; src: 'db' | 'file' | string }
export interface CompareRow {
  key: string; serial: string; item: string; param: string; config: string; phase: string; tap: string; unit: string;
  basis: string; normT: number | null; cur: number; status: string;
  xx: ComparePoint | null; base: ComparePoint | null; previous: ComparePoint | null;
  fromXX: number | null; fromBase: number | null; fromPrevious: number | null; trendWarn: boolean; n: number;
  /** nhãn ô trên bảng nhập (hàng · cột), app.js thêm vào */
  label?: string;
}
export interface ComparePageProps {
  rows: CompareRow[];
  /** lý do không dựng được bảng (vd chưa có số chế tạo) */
  error?: string;
  noFactory: boolean;
}

const ITEM: Record<string, string> = {
  NOLOAD: 'Không tải', IR: 'Cách điện', BUSHING: 'Sứ', BUSHING_AC: 'Thử AC sứ', TGD: 'tgδ', WTGD: 'tgδ cuộn dây', DCR: 'R một chiều',
  RATIO: 'Tỷ số biến', OLTC: 'OLTC', MOISTURE: 'Độ ẩm', BCT: 'CT chân sứ', BCT_DCR: 'CT chân sứ – R', BCT_EXC: 'CT chân sứ – từ hóa',
  BCT_IR: 'CT chân sứ – cách điện', BCT_RATIO: 'CT chân sứ – tỷ số',
};
const KIND: Record<string, string> = { FAT: 'XX', SAT: 'LĐ', PERIODIC: 'ĐK', AFTER_REPAIR: 'SC', ABNORMAL: 'BT', SPARE: 'DP' };
const ST: Record<string, string> = { pass: 'Đạt', warn: 'Cần xem xét', fail: 'Không đạt', missing: 'Thiếu dữ liệu', info: 'Tham khảo' };

const fmt = (v: number) => (Number.isFinite(v)
  ? v.toLocaleString('vi-VN', Math.abs(v) >= 1000 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 5 }) : '—');
const pct = (v: number | null) => (v === null || !Number.isFinite(v) ? '' : `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')} %`);
const year = (d: string) => String(d || '').slice(0, 4);
const pointLabel = (p: ComparePoint) => `${KIND[p.kind] || 'Lần'} ${year(p.date)}${p.src === 'file' ? ' (file)' : ''}`.trim();

function Cell({ p, d }: { p: ComparePoint | null; d: number | null }) {
  if (!p) return <><td className="num muted">—</td><td /></>;
  return (
    <>
      <td className="num" title={`${pointLabel(p)} · ${p.date}`}>{fmt(p.value)}<div className="cmp-src">{pointLabel(p)}</div></td>
      <td className="num cmp-pct">{pct(d)}</td>
    </>
  );
}

export function ComparePage({ rows, error, noFactory }: ComparePageProps) {
  const [item, setItem] = useState('');
  const [only, setOnly] = useState<'all' | 'ref' | 'attn'>('all');
  const items = useMemo(() => [...new Set(rows.map(r => r.item))], [rows]);
  const shown = rows.filter(r => (!item || r.item === item)
    && (only === 'all' || (only === 'ref' ? !!(r.xx || r.base) : r.trendWarn || r.status === 'fail' || r.status === 'warn')));
  const nRef = rows.filter(r => r.xx || r.base).length;
  const nAttn = rows.filter(r => r.trendWarn || r.status === 'fail' || r.status === 'warn').length;

  return (
    <>
      <div className="panel-head ph">
        <PageIcon page="compare" />
        <div className="ph-title"><h2>Đối chiếu số liệu</h2><span className="en">{stepText('f5', 'lần này / xuất xưởng / khởi đầu / lần trước')}</span></div>
      </div>
      {error ? <div className="callout warn">{error}</div> : (
        <>
          <p className="hint-text">
            {rows.length} giá trị đo lần này; {nRef} có số liệu để so. Giá trị so sánh đã quy đổi như khi lưu CSDL (R cách điện, tgδ về 20 °C; R một chiều về 75 °C);
            % lệch tính so với từng mốc. Mốc khởi đầu: lần sau sửa chữa được chọn → xuất xưởng → sau lắp đặt → lần sớm nhất.
            {noFactory && ' Biên bản đang chọn “Chưa có số liệu xuất xưởng”: cột XX vẫn hiện để tham khảo nếu CSDL có lần xuất xưởng.'}
          </p>
          <div className="cmp-tools">
            <label className="field"><span>Hạng mục</span>
              <select value={item} onChange={e => setItem(e.target.value)}>
                <option value="">Tất cả ({rows.length})</option>
                {items.map(it => <option key={it} value={it}>{ITEM[it] || it} ({rows.filter(r => r.item === it).length})</option>)}
              </select>
            </label>
            <div className="filters" role="group" aria-label="Lọc dòng">
              <button type="button" className={only === 'all' ? 'on' : ''} onClick={() => setOnly('all')}>Tất cả · {rows.length}</button>
              <button type="button" className={only === 'ref' ? 'on' : ''} onClick={() => setOnly('ref')}>Có số liệu so sánh · {nRef}</button>
              <button type="button" className={only === 'attn' ? 'on' : ''} onClick={() => setOnly('attn')}>Cần chú ý · {nAttn}</button>
            </div>
            <button type="button" className="btn" data-act="xlsx" title="Toàn bộ dòng đánh giá, giới hạn, căn cứ">Xuất so sánh .xlsx</button>
          </div>
          {!shown.length ? <div className="empty">{rows.length ? 'Không có dòng nào theo bộ lọc.' : 'Chưa có số liệu đo — nhập ở bước 4.'}</div> : (
            <div className="grid-wrap">
              <table className="ftable cmp-table">
                <thead>
                  <tr>
                    <th>Hạng mục</th><th>Vị trí đo · đại lượng</th><th className="num">Lần này</th>
                    <th className="num">Xuất xưởng</th><th className="num">% so XX</th>
                    <th className="num">Khởi đầu</th><th className="num">% so khởi đầu</th>
                    <th className="num">Lần trước</th><th className="num">% so lần trước</th><th>Đánh giá</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(r => (
                    <tr key={`${r.key}|${r.serial}|${r.item}|${r.param}|${r.config}|${r.phase}|${r.tap}`} className={r.trendWarn ? 'st-warn' : r.status ? `st-${r.status}` : ''}>
                      <td>{ITEM[r.item] || r.item}</td>
                      <td title={[r.param, r.config].filter(Boolean).join(' · ')}>{r.label || [r.param, r.config, r.phase && `pha ${r.phase}`, r.tap && `nấc ${r.tap.toLowerCase()}`].filter(Boolean).join(' · ')}{r.unit && !(r.label || '').includes(`(${r.unit})`) ? ` (${r.unit})` : ''}</td>
                      <td className="num"><b>{fmt(r.cur)}</b>{r.normT !== null && <div className="cmp-src">@{r.normT} °C</div>}</td>
                      <Cell p={r.xx} d={r.fromXX} />
                      <Cell p={r.base} d={r.fromBase} />
                      <Cell p={r.previous} d={r.fromPrevious} />
                      <td>
                        {r.status && <span className={`badge st-${r.status}`}>{ST[r.status] || r.status}</span>}
                        {r.trendWarn && <span className="badge st-warn" title="Vượt ngưỡng xu hướng so với khởi đầu / lần trước">Xu hướng</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
