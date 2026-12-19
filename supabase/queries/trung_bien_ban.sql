-- CHỈ ĐỌC — liệt kê biên bản hiện trường đang trùng, để dọn tay trước khi chạy migration 20261220000100_session_dedupe.sql.
-- Chạy trong Supabase SQL Editor. Không xóa / sửa gì.
-- Mỗi nhóm: cùng thiết bị + cùng ngày (trung_theo = 'cùng ngày') hoặc cùng thiết bị + cùng số BB chuẩn hóa ('cùng số BB').
-- Gợi ý dọn: giữ bản 'final' có nhiều ô số liệu nhất (n_values) / cập nhật gần nhất; bản còn lại xóa ở trang Biên bản đã lưu
-- (bản nháp: người tạo hoặc admin; bản đã chốt: chỉ admin). Thí nghiệm lần 2 thật trong ngày: giữ lại, báo để đánh day_seq = 2.
with s as (
  select ts.id, e.serial_no, e.class_code, ts.equipment_id, ts.test_date, ts.kind, ts.status, ts.report_no,
         nullif(upper(regexp_replace(coalesce(ts.report_no, ''), '\s', '', 'g')), '') as report_no_norm,
         ts.source, ts.source_file,
         (select count(*) from public.measurements m where m.session_id = ts.id) as n_values,
         (select count(*) from public.documents d where d.session_id = ts.id) as n_docs,
         ts.created_at, ts.updated_at
  from public.test_sessions ts
  join public.equipment e on e.id = ts.equipment_id
  where ts.kind <> 'FAT'
)
select 'cùng ngày' as trung_theo, s.*
from s
where (equipment_id, test_date) in (select equipment_id, test_date from s group by 1, 2 having count(*) > 1)
union all
select 'cùng số BB', s.*
from s
where report_no_norm is not null
  and (equipment_id, report_no_norm) in
      (select equipment_id, report_no_norm from s where report_no_norm is not null group by 1, 2 having count(*) > 1)
order by serial_no, test_date, trung_theo, status desc, n_values desc, updated_at desc;
