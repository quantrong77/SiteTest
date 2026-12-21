-- Loại thiết bị Kháng điện khô (lõi không khí): kháng trung tính, kháng hạn dòng — QĐ 1901 Điều 16
-- (khác kháng điện dầu KH: Điều 9 Bảng 3). Chạy lại không lỗi.
insert into public.equipment_classes (code, name_vi, qd1901, is_component) values
  ('KK', 'Kháng điện khô (lõi không khí)', 'Điều 16', false)
on conflict (code) do nothing;
