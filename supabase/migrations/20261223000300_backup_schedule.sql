-- Sao lưu tự động (X43): Quản trị chọn giờ sao lưu hằng ngày (giờ Việt Nam) hoặc tắt / bật sao lưu tự động từ trang "Sao lưu dữ liệu".
-- Đổi lịch pg_cron 'sao-luu-hang-ngay' (tạo ở 20261223000200_backup_runs.sql). pg_cron tính giờ UTC: giờ UTC = giờ Việt Nam − 7.
-- Tắt chỉ dừng lịch tự động; nút "Sao lưu ngay" và lịch kiểm tra 5 phút vẫn chạy. File chạy lại được nhiều lần.

create or replace function public.backup_set_schedule(p_enabled boolean, p_hour int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  jid bigint;
  sched text;
  v jsonb;
begin
  if not public.is_admin() then raise exception 'Chỉ admin' using errcode = '42501'; end if;
  if p_enabled is null then raise exception 'Thiếu lựa chọn bật / tắt' using errcode = '22023'; end if;
  if p_hour is not null and (p_hour < 0 or p_hour > 23) then raise exception 'Giờ sao lưu phải từ 0 đến 23' using errcode = '22023'; end if;
  if to_regclass('cron.job') is null then
    raise exception 'Chưa bật pg_cron: bật ở Database → Extensions rồi chạy lại migration 20261223000200_backup_runs.sql' using errcode = '55000';
  end if;
  execute 'select jobid from cron.job where jobname = $1' into jid using 'sao-luu-hang-ngay';
  if jid is null then
    raise exception 'Chưa có lịch sao lưu hằng ngày: chạy lại migration 20261223000200_backup_runs.sql' using errcode = '55000';
  end if;
  if p_hour is not null then sched := format('0 %s * * *', (p_hour + 17) % 24); end if;   -- giờ Việt Nam (UTC+7) → UTC
  execute 'select cron.alter_job(job_id := $1, schedule := $2, active := $3)' using jid, sched, p_enabled;
  execute $q$select jsonb_build_object('name', jobname, 'schedule', schedule, 'active', active) from cron.job where jobid = $1$q$ into v using jid;
  return v;
end $$;
revoke execute on function public.backup_set_schedule(boolean, int) from public, anon;
grant execute on function public.backup_set_schedule(boolean, int) to authenticated;
