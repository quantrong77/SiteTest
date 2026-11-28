// File Excel DIRANA xuất từ Primary Test Manager: sứ xuyên (profile "Spare bushing", sheet "SU 500", "SU TT", "SU 35.1"…, pha theo tên job)
// và cách điện cuộn dây (profile H-T, sheet "PHA A", "PHA A_L4"…). Workbook dựng bằng SheetJS với số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const F = [0.01, 0.1, 1, 15, 50, 400, 1000];

function sheet(name, profile, date, oilT, extra) {
  const rows = [[], ['', name], [], [], [], ['', 'DIRANA Test'],
    ['', 'Measurement profile', '', profile, '', 'Measurement sequence', '', 'FDS only'],
    ['', 'Execution date', '', date, '', 'Asset with screen electrode', '', 'no'],
    ['', 'Start frequency', '', '1 kHz', '', 'Oil temperature', '', `${oilT} °C`], [], [], [], [], [], [], [], [], [], [],
    ['', 'Measurements'], [], ['', 'Name', '', name, '', 'Channel', '', 1],
    ['', 'Moisture in cellulose', '', extra.moist ?? '', '%', 'Capacitance @ 50 Hz', '', extra.c50],
    ['', 'Moisture category', '', extra.cat || 'unknown', '', 'Capacitance @ 60 Hz', '', extra.c50],
    ['', 'Moisture saturation', '', '', '', 'Tan δ / Power factor @ 50 Hz', '', `${extra.tan}% / ${extra.tan}%`],
    ['', 'Max. stop frequency reached', '', 'no'], [], [],
    ['', 'Name', name], [], ['', 'Frequency in Hz', 'Dissipation factor', 'Power factor', "C'", "C''"]];
  F.forEach((f, i) => rows.push(['', f, extra.tan + i * 0.1, extra.tan + i * 0.1, 7e-10 - i * 1e-12, -3e-12]));
  return rows;
}
function book(ctx, jobName, tests) {
  const X = ctx.XLSX, wb = X.utils.book_new();
  const pad = n => Array.from({ length: n }, () => []);
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[], ['', 'Job'], [], ['', 'General'], ['', 'Name', '', jobName], ...pad(16),
    ['', 'Result state', '', 'Assessment', 'Test name', '', '', 'Date', 'Time'], ...tests.map(t => ['', 'Executed', '', '', t[0], '', '', t[2], t[3]])]), 'Job');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[], ['', 'Asset'], [], [], [], ['', 'Asset type', '', tests[0][1] === 'Spare bushing' ? 'With test tap' : 'Auto w/ tert']]), 'Asset');
  tests.forEach(([n, prof, d, , oil, extra]) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sheet(n, prof, d, oil, extra)), n));
  return X.write(wb, { type: 'array', bookType: 'xlsx' });
}

test('DFR sứ xuyên từ Excel PTM: sheet "SU 500 / 220 / TT / 35.1 / 35.2" → HV, MV, N, LV1, LV2; pha theo tên job; ngày dd/mm/yyyy', () => {
  const c = load(CORE);
  const buf = book(c, 'Bushing_Pha B', [['SU 500', 'Spare bushing', '28-Nov-26', '12:09:41 PM', 25, { c50: '731.709 pF', tan: 0.33 }],
    ['SU 220', 'Spare bushing', '28-Nov-26', '3:43:08 PM', 22, { c50: '1.234 nF', tan: 0.35 }],
    ['SU TT', 'Spare bushing', '28-Nov-26', '3:17:39 PM', 22, { c50: '650.961 pF', tan: 0.36 }],
    ['SU 35.1', 'Spare bushing', '28-Nov-26', '4:18:14 PM', 22, { c50: '664.349 pF', tan: 0.36 }],
    ['SU 35.2', 'Spare bushing', '28-Nov-26', '4:36:47 PM', 22, { c50: '653.483 pF', tan: 0.36 }]]);
  const ms = c.DiranaXlsx.parse(buf, 'Bushing_Pha B.xlsx').map(m => Object.assign(m, c.Dirana.identify(m.name, { job: m.job, file: m.file })));
  eq(ms.map(m => [m.name, m.label, m.phase, m.date, m.ins || '']), [
    ['SU 500', '500', 'B', '28/11/2026 12:09:41', ''], ['SU 220', '220', 'B', '28/11/2026 15:43:08', ''], ['SU TT', 'TT', 'B', '28/11/2026 15:17:39', ''],
    ['SU 35.1', '35.1', 'B', '28/11/2026 16:18:14', ''], ['SU 35.2', '35.2', 'B', '28/11/2026 16:36:47', '']]);
  let n = 0;
  const merged = c.Dirana.merge([], ms, () => `id${n++}`);
  eq(merged.map(m => [m.label, m.side, m.phase, m.use]), [['500', 'HV', 'B', true], ['220', 'MV', 'B', true], ['TT', 'N', 'B', true], ['35.1', 'LV1', 'B', true], ['35.2', 'LV2', 'B', true]]);
  // bảng phụ lục: tgδ, C tại 15 Hz / 400 Hz
  const row = c.Dfr.table(merged).find(r => r.side === 'HV');
  assert.ok(Math.abs(row.values[400].tan - 0.83) < 1e-9 && row.m.f.length === F.length);
});

test('nhận dạng sứ / pha theo tên: "Sứ 220 pha A", "Bushing N", tên file khi job không ghi pha; tên CSV cũ không đổi', () => {
  const c = load(CORE), id = (n, ctx) => JSON.parse(JSON.stringify(c.Dirana.identify(n, ctx)));
  eq(id('Sứ 220 pha A'), { side: '', phase: 'A', label: '220' });
  eq(id('Bushing N', { job: 'MBA AT2', file: 'Bushing-Pha C.xlsx' }), { side: 'N', phase: 'C', label: 'TT' });
  eq(id('SU 35.1', {}), { side: 'LV1', phase: '', label: '35.1' });
  eq(id('bushing35_2_A'), { side: 'LV2', phase: 'A', label: '35.2' });
  eq(id('PHA A'), { side: '', phase: '', label: '' });
});

test('DFR cách điện cuộn dây từ Excel PTM: "PHA A", "PHA A_L4" → pha A, CHT; chọn lần đo muộn nhất', () => {
  const c = load(CORE);
  const buf = book(c, 'AT2', [['PHA A', 'H-T', '27-Nov-26', '10:44:07 AM', 30, { moist: 0.5, cat: 'dry', c50: '3.694 nF', tan: 0.12 }],
    ['PHA A_L4', 'H-T', '28-Nov-26', '9:01:57 AM', 22, { moist: 0.3, cat: 'dry', c50: '3.697 nF', tan: 0.13 }],
    ['PHA B', 'H-T', '28-Nov-26', '10:58:56 AM', 22, { moist: 0.4, cat: 'dry', c50: '3.669 nF', tan: 0.14 }]]);
  const ms = c.DiranaXlsx.parse(buf, 'Cachdienran.xlsx');
  eq(ms.map(m => [m.name, m.ins, c.DfrW.phaseIn(m.name), m.date, m.c50]), [
    ['PHA A', 'CHT', 'A', '27/11/2026 10:44:07', 3694], ['PHA A_L4', 'CHT', 'A', '28/11/2026 09:01:57', 3697], ['PHA B', 'CHT', 'B', '28/11/2026 10:58:56', 3669]]);
  const M = c.EquipmentTypes.get('MBA'), cfg = Object.assign(M.defaultCfg(), { template: '3P', topology: 'bank1p' });
  let n = 0;
  const items = c.DfrW.merge([], ms, () => `w${n++}`, cfg);
  eq(c.DfrW.chosen(items).map(m => [m.name, m.phase]).sort(), [['PHA A_L4', 'A'], ['PHA B', 'B']]);
  eq(['PHA A_L4', 'Pha B lần 2', 'CHT_C', 'Cachdienran'].map(x => c.DfrW.phaseIn(x)), ['A', 'B', 'C', '']);
});

test('sheet "SU 35.2" mà phép đo bên trong vẫn tên "SU TT": lấy theo tên sheet, không ghi đè sứ trung tính', () => {
  const c = load(CORE), X = c.XLSX;
  const buf = book(c, 'Bushing-Pha A', [['SU TT', 'Spare bushing', '27-Nov-26', '11:41:56 AM', 22, { c50: '647.99 pF', tan: 0.36 }],
    ['SU 35.2', 'Spare bushing', '27-Nov-26', '12:43:39 PM', 22, { c50: '640.125 pF', tan: 0.4 }]]);
  // đổi tên phép đo trong sheet "SU 35.2" thành "SU TT"
  const wb = X.read(buf, { type: 'array' }), ws = wb.Sheets['SU 35.2'];
  Object.keys(ws).forEach(k => { if (ws[k] && ws[k].v === 'SU 35.2') { ws[k].v = 'SU TT'; ws[k].w = 'SU TT'; } });
  const ms = c.DiranaXlsx.parseWorkbook(wb, 'Bushing-Pha A.xlsx').map(m => Object.assign(m, c.Dirana.identify(m.name, { job: m.job, file: m.file })));
  eq(ms.map(m => [m.name, m.measName || '', m.side, m.phase, m.c50, m.date]), [['SU TT', '', 'N', 'A', 647.99, '27/11/2026 11:41:56'], ['SU 35.2', 'SU TT', 'LV2', 'A', 640.125, '27/11/2026 12:43:39']]);
  let n = 0;
  eq(c.Dirana.merge([], ms, () => `id${n++}`).map(m => [m.name, m.side]), [['SU TT', 'N'], ['SU 35.2', 'LV2']]);
});
