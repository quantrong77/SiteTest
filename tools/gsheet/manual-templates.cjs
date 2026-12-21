// Mẫu phiếu hiện trường chỉ có trên Google Sheet (app chưa có biểu mẫu BBTN): Chống sét van (QĐ 1901 Điều 15, Bảng 26 mục II)
// và Dao cách ly, dao tiếp địa (Điều 13, Bảng 22). Cùng định dạng hàng với Spec.gs (build-spec.cjs ghép vào).
// Hàng bảng có thể kèm quy tắc đánh giá nhanh (phần tử thứ 6 của hàng 'R'), chỉ dùng ngưỡng QĐ 1901 ghi rõ:
//   {min|max: số, unit}  mọi pha ≥ / ≤ ngưỡng          {spreadMin: %}  (Rmax − Rmin)/Rmin × 100 ≤ %
//   {range: số, unit}    max − min ≤ ngưỡng            {ok: 'Đạt'}     mọi pha chọn Đạt
//   {leak: [a, b], ref}  dòng rò tổng: ≤a (hoặc ≤1,3 × hàng ref) bình thường, ≤b cảnh báo, >b tách khỏi vận hành
//   {times: k, ref}      ≤ k × giá trị khởi đầu (hàng ref)
//   {maxField: khóa}     ≤ giới hạn NSX nhập ở ô khóa   {maxOpt: khóa, limits: [..]}  giới hạn theo lựa chọn ở ô khóa
// Không có ma trận chu kỳ: Bảng 22, 26 trong bản QĐ đang có không tách rõ cột chu kỳ, nên mọi mục đều hiện;
// người thí nghiệm bỏ tích "Thực hiện" ở mục không làm. Ghi chú chu kỳ chắc chắn ghi ngay ở tên mục.
'use strict';

const PH = [['a', 'b', 'c'], ['Pha A', 'Pha B', 'Pha C']];
const OKNG = ['Đạt', 'Không đạt'];
const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 1 năm', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Sau sửa chữa/đại tu', 'Đột xuất'];

const grid = (id, title, rows, opts) => [['G', id, title, PH[0], PH[1], [opts || null, opts || null, opts || null]]]
  .concat(rows.map(r => ['R', id, r[0], r[1], '111'].concat(r[2] ? [r[2]] : [])));

const head = extra => [
  ['F', 'meta.project', 'Tên trạm'], ['F', 'meta.site', 'Ngăn lộ / vị trí'], ['F', 'meta.date', 'Ngày thí nghiệm'],
  ['F', 'meta.reason', 'Lý do thí nghiệm', REASONS],
  ['F', 'meta.manuf', 'Hãng sản xuất'], ['F', 'meta.type', 'Kiểu loại'],
  ['F', 'meta.serial', 'Số chế tạo pha A (hoặc cả bộ)'], ['F', 'meta.serialB', 'Số chế tạo pha B'], ['F', 'meta.serialC', 'Số chế tạo pha C'],
  ['F', 'meta.year', 'Năm sản xuất'],
].concat(extra, [['F', 'meta.temp', 'Nhiệt độ môi trường (°C)'], ['F', 'meta.humid', 'Độ ẩm (%)']]);
const remark = [['F', 'meta.remark', 'Ghi chú, kiến nghị', 'long']];

const CSV = {
  id: 'CSV_ZNO', type: 'CSV', label: 'Chống sét van không khe hở (bộ 3 pha)', manual: true, cfg: {}, cycles: null,
  head: head([
    ['F', 'csv.ur', 'Điện áp định mức Ur (kV)'], ['F', 'csv.uc', 'Điện áp vận hành liên tục Uc (kV)'],
    ['F', 'csv.counter', 'Kiểu bộ đếm sét / đồng hồ dòng rò'],
  ]),
  sections: [
    { id: 'vis', no: 1, title: 'Kiểm tra bên ngoài', rows: grid('csv.vis', 'Kết quả kiểm tra', [
      ['body', 'Vỏ sứ / polymer (nứt, vỡ, bẩn)', { ok: 'Đạt' }], ['conn', 'Đầu cực, dây nối, tiếp địa', { ok: 'Đạt' }],
      ['base', 'Đế cách điện', { ok: 'Đạt' }]], OKNG) },
    { id: 'ir', no: 2, title: 'Điện trở cách điện', rows: grid('csv.ir', 'Điện trở cách điện (MΩ)', [
      ['main', 'Phần chính, Mê-gôm-mét ≥2500 V', { min: 1000, unit: 'MΩ' }],
      ['base', 'Phần đế cách điện, Mê-gôm-mét 1000 V', { min: 2, unit: 'MΩ' }]]) },
    { id: 'leak', no: 3, title: 'Dòng điện rò tổng ở điện áp vận hành (khi có nguồn phù hợp; không cần nếu có đồng hồ dòng rò)', rows: grid('csv.leak', 'Dòng điện rò tổng', [
      ['u', 'Điện áp đặt (kV)'], ['i', 'Dòng rò tổng Irò đo được (mA)', { leak: [2, 2.8], ref: 'i0' }],
      ['im', 'Irò đọc trên đồng hồ dòng rò (mA)', { leak: [2, 2.8], ref: 'i0' }],
      ['i0', 'Irò* ngay sau đóng điện lần đầu (mA)']]) },
    { id: 'ref', no: 4, title: 'Dòng / điện áp tham chiếu theo NSX (khi có nguồn phù hợp)', rows: grid('csv.ref', 'Giá trị tham chiếu', [
      ['iref', 'Dòng tham chiếu Iref (mA)'], ['uref', 'Điện áp tham chiếu Uref đo được (kV)'], ['urefn', 'Uref theo NSX (kV)']]) },
    { id: 'counter', no: 5, title: 'Kiểm tra thiết bị đếm sét, đồng hồ đo dòng rò', rows: grid('csv.cnt', 'Bộ đếm sét, đồng hồ dòng rò', [
      ['before', 'Số đếm trước thử'], ['after', 'Số đếm sau thử'],
      ['cnt', 'Bộ đếm sét làm việc', { ok: 'Đạt' }], ['meter', 'Đồng hồ dòng rò chỉ thị', { ok: 'Đạt' }]], null) },
    { id: 'res', no: 6, title: 'Dòng rò thành phần điện trở (đo online khi CSV mang điện áp lưới)', rows: grid('csv.res', 'Dòng rò thành phần điện trở', [
      ['ir', 'Thành phần điện trở Ir đo được (µA)', { times: 4, ref: 'ir0' }], ['ir0', 'Ir giá trị khởi đầu (µA)'],
      ['i3', 'Thành phần sóng hài bậc 3 (µA), nếu đo']]) },
    { id: 'thermal', no: 7, title: 'Kiểm tra nhiệt độ 3 pha (camera nhiệt)', rows: grid('csv.thermal', 'Nhiệt độ thân CSV', [
      ['t', 'Nhiệt độ điểm nóng nhất (°C)', { range: 10, unit: '°C' }]]) },
  ],
  remark,
};

const DCL = {
  id: 'DCL', type: 'DCL', label: 'Dao cách ly, dao tiếp địa (3 pha)', manual: true, cfg: {}, cycles: null,
  head: head([
    ['F', 'dcl.ur', 'Điện áp định mức (kV)'], ['F', 'dcl.ir', 'Dòng điện định mức (A)'],
    ['F', 'dcl.drive', 'Truyền động', ['Động cơ', 'Bằng tay']], ['F', 'dcl.es', 'Có dao tiếp địa', ['Có', 'Không']],
    ['F', 'dcl.rcMax', 'R tiếp xúc mạch chính tối đa theo NSX (µΩ), nếu có'],
    ['F', 'dcl.rcEsMax', 'R tiếp xúc dao tiếp địa tối đa theo NSX (µΩ), nếu có'],
  ]),
  sections: [
    { id: 'vis', no: 1, title: 'Kiểm tra bên ngoài', rows: grid('dcl.vis', 'Kết quả kiểm tra', [
      ['ins', 'Sứ cách điện', { ok: 'Đạt' }], ['blade', 'Lưỡi dao, tiếp điểm chính', { ok: 'Đạt' }],
      ['mech', 'Bộ truyền động, khớp nối', { ok: 'Đạt' }], ['gnd', 'Nối đất', { ok: 'Đạt' }]], OKNG) },
    { id: 'op', no: 2, title: 'Thao tác, liên động, tiếp điểm phụ', rows: grid('dcl.op', 'Kết quả kiểm tra', [
      ['man', 'Đóng / mở bằng tay 3 lần', { ok: 'Đạt' }], ['rem', 'Đóng / mở từ xa 3 lần', { ok: 'Đạt' }],
      ['lock', 'Khóa liên động cơ khí lưỡi chính – dao nối đất', { ok: 'Đạt' }],
      ['auxw', 'Sự làm việc của các tiếp điểm phụ', { ok: 'Đạt' }]], OKNG) },
    { id: 'ir', no: 3, title: 'Điện trở cách điện', rows: grid('dcl.ir', 'Điện trở cách điện (MΩ)', [
      ['main', 'Phần dẫn điện sơ cấp – đất, giữa các cực, Mê-gôm-mét ≥2500 V', { min: 1000, unit: 'MΩ' }],
      ['ctrl', 'Mạch điều khiển, thứ cấp, 500 V (định kỳ: 6 năm/lần cùng mạch nhị thứ)', { min: 2, unit: 'MΩ' }],
      ['motor', 'Động cơ truyền động']]) },
    { id: 'rc', no: 4, title: 'Điện trở tiếp xúc, dòng một chiều 100 A đến dòng định mức', rows: grid('dcl.rc', 'Điện trở tiếp xúc (µΩ)', [
      ['main', 'Mạch chính DCL (giữa 2 cực cao áp)', { spreadMin: 50, maxField: 'dcl.rcMax' }],
      ['es', 'Lưỡi dao tiếp địa', { maxField: 'dcl.rcEsMax' }]]) },
    { id: 'aux', no: 5, title: 'Điện trở tiếp xúc tiếp điểm phụ', rows: [
      ['F', 'dcl.auxType', 'Loại tiếp điểm phụ', ['Dòng định mức 2–10 A', 'Dòng định mức 200 mA']]]
      .concat(grid('dcl.aux', 'Điện trở tiếp điểm phụ (Ω)', [
        ['no', 'Tiếp điểm thường mở', { maxOpt: 'dcl.auxType', limits: [50, 1], unit: 'Ω' }],
        ['nc', 'Tiếp điểm thường đóng', { maxOpt: 'dcl.auxType', limits: [50, 1], unit: 'Ω' }]])) },
    { id: 'hv', no: 6, title: 'Cao áp xoay chiều 50 Hz, 1 phút (DCL ≤35 kV, sau lắp đặt; Bảng 23, DCL đã vận hành 80 %)', rows: [
      ['F', 'dcl.hvU', 'Điện áp thử (kV)']].concat(grid('dcl.hv', 'Kết quả thử', [['res', 'Chịu được điện áp thử', { ok: 'Đạt' }]], OKNG)) },
  ],
  remark,
};

module.exports = { MANUAL: [CSV, DCL] };
