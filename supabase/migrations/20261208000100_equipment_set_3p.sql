-- =====================================================================================
-- C107 GĐ 0 — Nhóm thiết bị dùng chung cho mọi loại (docs/KE_HOACH_THIET_BI.md, mục 3).
-- BANK_1P: tổ 3 MBA / kháng 1 pha rời (như cũ).
-- SET_3P : bộ 3 thiết bị 1 pha cùng ngăn (TI, TU, CSV, MC 1 pha…) — một BBTN cho cả 3 pha.
-- class_code bắt buộc ghi rõ (bỏ mặc định 'MBA'); dữ liệu cũ giữ nguyên.
-- Chạy lại an toàn (idempotent).
-- =====================================================================================

alter table public.equipment_groups drop constraint if exists equipment_groups_kind_check;
alter table public.equipment_groups
  add constraint equipment_groups_kind_check check (kind in ('BANK_1P', 'SET_3P'));
alter table public.equipment_groups alter column class_code drop default;

comment on table public.equipment_groups is
  'Nhóm thiết bị theo pha: BANK_1P = tổ 3 máy 1 pha rời (MBA, kháng); SET_3P = bộ 3 thiết bị 1 pha cùng ngăn (TI, TU, CSV, MC…). Thành viên theo pha và theo thời gian ở equipment_group_members.';
