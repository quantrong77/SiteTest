-- Gộp trạm trùng: trạm cũ ghi "Trạm <cấp> <tên>" vào trạm "TBA <cấp> <tên>" cùng tên (bỏ chữ Trạm / TBA, bỏ dấu,
-- không phân biệt hoa thường, khoảng trắng). Dùng sau khi nạp danh mục bằng tools/catalog_sql.py mà CSDL đã có trạm tên khác kiểu.
--
-- Làm trong một giao dịch:
--   1. Ngăn của trạm cũ không trùng mã ngăn của trạm mới: chuyển nguyên ngăn sang trạm mới (thiết bị, lịch sử đi theo ngăn).
--   2. Ngăn trùng mã: chuyển thiết bị, lịch sử vị trí lắp đặt, biên bản (test_sessions.bay_id), tổ / bộ 3 pha sang ngăn mới —
--      giữ nguyên ngày lắp đặt (không ghi thêm lần "chuyển ngăn" hôm nay) — rồi xóa ngăn cũ đã trống.
--   3. Thông tin trạm cũ (mã, địa chỉ, ngày đóng điện, ghi chú, đơn vị, cấp điện áp) chép sang trạm mới nếu trạm mới còn trống;
--      khu vực (region) giữ của trạm mới. Xóa trạm cũ đã trống.
-- Một trạm cũ khớp nhiều trạm mới: dừng, không đổi gì.
--
-- NÊN chạy thử trước: đổi "commit;" ở cuối thành "rollback;", xem bảng kết quả, rồi chạy thật. Supabase hỏi RLS: chọn
-- "Run without RLS" (chỉ có bảng tạm).
begin;

create or replace function pg_temp.vn_key(t text) returns text language sql immutable as $$
  select regexp_replace(lower(translate(coalesce(t, ''),
    'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿĀāĂăĄąĆćĈĉĊċČčĎďĐđĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĨĩĪīĬĭĮįİĴĵĶķĹĺĻļĽľŃńŅņŇňŌōŎŏŐőŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽžƠơƯưǍǎǏǐǑǒǓǔǕǖǗǘǙǚǛǜǞǟǠǡǦǧǨǩǪǫǬǭǰǴǵǸǹǺǻȀȁȂȃȄȅȆȇȈȉȊȋȌȍȎȏȐȑȒȓȔȕȖȗȘșȚțȞȟȦȧȨȩȪȫȬȭȮȯȰȱȲȳḀḁḂḃḄḅḆḇḈḉḊḋḌḍḎḏḐḑḒḓḔḕḖḗḘḙḚḛḜḝḞḟḠḡḢḣḤḥḦḧḨḩḪḫḬḭḮḯḰḱḲḳḴḵḶḷḸḹḺḻḼḽḾḿṀṁṂṃṄṅṆṇṈṉṊṋṌṍṎṏṐṑṒṓṔṕṖṗṘṙṚṛṜṝṞṟṠṡṢṣṤṥṦṧṨṩṪṫṬṭṮṯṰṱṲṳṴṵṶṷṸṹṺṻṼṽṾṿẀẁẂẃẄẅẆẇẈẉẊẋẌẍẎẏẐẑẒẓẔẕẖẗẘẙẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặẸẹẺẻẼẽẾếỀềỂểỄễỆệỈỉỊịỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợỤụỦủỨứỪừỬửỮữỰựỲỳỴỵỶỷỸỹ',
    'AAAAAACEEEEIIIINOOOOOUUUUYaaaaaaceeeeiiiinooooouuuuyyAaAaAaCcCcCcCcDdddEeEeEeEeEeGgGgGgGgHhIiIiIiIiIJjKkLlLlLlNnNnNnOoOoOoRrRrRrSsSsSsSsTtTtUuUuUuUuUuUuWwYyYZzZzZzOoUuAaIiOoUuUuUuUuUuAaAaGgKkOoOojGgNnAaAaAaEeEeIiIiOoOoRrRrUuUuSsTtHhAaEeOoOoOoOoYyAaBbBbBbCcDdDdDdDdDdEeEeEeEeEeFfGgHhHhHhHhHhIiIiKkKkKkLlLlLlLlMmMmMmNnNnNnNnOoOoOoOoPpPpRrRrRrRrSsSsSsSsSsTtTtTtTtUuUuUuUuUuVvVvWwWwWwWwWwXxXxYyZzZzZzhtwyAaAaAaAaAaAaAaAaAaAaAaAaEeEeEeEeEeEeEeEeIiIiOoOoOoOoOoOoOoOoOoOoOoOoUuUuUuUuUuUuUuYyYyYyYy')),
    '[^a-z0-9]', '', 'g')
$$;
-- khóa trạm: bỏ chữ "Trạm" / "TBA" ở đầu tên
create or replace function pg_temp.sub_key(t text) returns text language sql immutable as $$
  select pg_temp.vn_key(regexp_replace(coalesce(t, ''), '^\s*(trạm|tram|tba)\s+', '', 'i'))
$$;

-- cặp trạm cũ → trạm mới (trạm mới tên bắt đầu "TBA", trạm cũ thì không)
create temp table _pair on commit drop as
  select o.id as old_id, o.name as old_name, n.id as new_id, n.name as new_name
  from public.substations o
  join public.substations n on pg_temp.sub_key(n.name) = pg_temp.sub_key(o.name) and n.id <> o.id
  where n.name ~* '^\s*tba\s' and o.name !~* '^\s*tba\s';
do $$ begin
  if exists (select 1 from _pair group by old_id having count(*) > 1) then
    raise exception 'Có trạm cũ khớp nhiều trạm "TBA …": %',
      (select string_agg(distinct old_name, '; ') from _pair where old_id in (select old_id from _pair group by old_id having count(*) > 1));
  end if;
end $$;

-- ngăn của trạm cũ ↔ ngăn cùng mã ở trạm mới (null: không trùng)
create temp table _bay on commit drop as
  select b.id as old_bay, b.code, p.old_id, p.new_id,
         (select nb.id from public.bays nb where nb.substation_id = p.new_id and pg_temp.vn_key(nb.code) = pg_temp.vn_key(b.code)
          order by nb.created_at limit 1) as new_bay
  from public.bays b join _pair p on b.substation_id = p.old_id;

-- (1) ngăn không trùng: chuyển sang trạm mới; thiết bị trong ngăn cập nhật trạm
update public.bays b set substation_id = x.new_id from _bay x where x.old_bay = b.id and x.new_bay is null;
update public.equipment e set substation_id = x.new_id from _bay x where x.new_bay is null and e.bay_id = x.old_bay;

-- (2) ngăn trùng mã: chuyển mọi tham chiếu sang ngăn mới
create temp table _eq on commit drop as
  select e.id from public.equipment e join _bay x on x.new_bay is not null and e.bay_id = x.old_bay;
create temp table _open on commit drop as
  select l.id from public.equipment_location l where l.to_date is null and l.equipment_id in (select id from _eq);
update public.equipment_location l set bay_id = x.new_bay from _bay x where x.new_bay is not null and l.bay_id = x.old_bay;
update public.test_sessions s set bay_id = x.new_bay from _bay x where x.new_bay is not null and s.bay_id = x.old_bay;
update public.equipment_groups g set bay_id = x.new_bay from _bay x where x.new_bay is not null and g.bay_id = x.old_bay;
update public.equipment e set bay_id = x.new_bay from _bay x where x.new_bay is not null and e.bay_id = x.old_bay;
-- trigger ghi lịch sử vừa đóng vị trí cũ và mở vị trí mới ngày hôm nay: bỏ bản mới, mở lại bản cũ (đã trỏ ngăn mới)
delete from public.equipment_location where equipment_id in (select id from _eq) and created_at = now() and id not in (select id from _open);
update public.equipment_location set to_date = null where id in (select id from _open);
delete from public.bays b using _bay x where x.new_bay is not null and b.id = x.old_bay;

-- (3) thiết bị gắn thẳng vào trạm cũ (không có ngăn); chép thông tin trạm; xóa trạm cũ
update public.equipment e set substation_id = p.new_id from _pair p where e.substation_id = p.old_id;
create temp table _old_info on commit drop as
  select p.new_id, s.code, s.address, s.commissioned_on, s.notes, s.owner_unit, s.voltage_kv
  from _pair p join public.substations s on s.id = p.old_id;
update public.substations set code = null where id in (select old_id from _pair);
update public.substations n set
  code = coalesce(n.code, o.code), address = coalesce(n.address, o.address), commissioned_on = coalesce(n.commissioned_on, o.commissioned_on),
  notes = coalesce(n.notes, o.notes), owner_unit = coalesce(n.owner_unit, o.owner_unit), voltage_kv = coalesce(n.voltage_kv, o.voltage_kv)
from _old_info o where o.new_id = n.id;
delete from public.substations s using _pair p where s.id = p.old_id;

-- kết quả: mỗi cặp đã gộp
select p.old_name as tram_cu, p.new_name as gop_vao,
       (select count(*) from _bay x where x.old_id = p.old_id and x.new_bay is null) as ngan_chuyen_sang,
       (select count(*) from _bay x where x.old_id = p.old_id and x.new_bay is not null) as ngan_trung_ma_da_gop,
       (select count(*) from public.equipment e where e.substation_id = p.new_id) as thiet_bi_cua_tram
from _pair p order by p.new_name;

commit;
