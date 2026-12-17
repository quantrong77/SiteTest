-- Danh mục Trạm – Ngăn – Thiết bị: chỉ Quản trị (admin) được xóa; Nhập liệu (editor) vẫn thêm và sửa.
-- Khớp quyền trên giao diện (js/ui/catalog-ui.js, Catalog.perm). Xóa thiết bị kéo theo (on delete cascade)
-- thiết bị con, các lần thí nghiệm và số liệu của thiết bị → giới hạn cho admin.
drop policy if exists substations_delete on public.substations;
create policy substations_delete on public.substations for delete to authenticated using (public.is_admin());

drop policy if exists bays_delete on public.bays;
create policy bays_delete on public.bays for delete to authenticated using (public.is_admin());

drop policy if exists equipment_delete on public.equipment;
create policy equipment_delete on public.equipment for delete to authenticated using (public.is_admin());
