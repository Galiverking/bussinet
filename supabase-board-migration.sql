-- ═══════════════════════════════════════════════════════════
-- กระดานเส้นทาง (board) — เพิ่มพิกัดให้ตาราง jobs
-- วิธีรัน: Supabase Dashboard → SQL Editor → วางทั้งไฟล์ → Run
-- ปลอดภัย: เพิ่มคอลัมน์ว่าง ไม่แตะข้อมูลเดิม
-- ═══════════════════════════════════════════════════════════

alter table public.jobs
  add column if not exists lat double precision,
  add column if not exists lng double precision;

-- ตรวจว่าพิกัดอยู่ในประเทศไทย (กันค่าที่พิมพ์ผิด)
alter table public.jobs
  drop constraint if exists jobs_lat_lng_thailand;
alter table public.jobs
  add constraint jobs_lat_lng_thailand check (
    (lat is null and lng is null) or
    (lat between 5 and 21 and lng between 96 and 106)
  );

create index if not exists jobs_lat_lng_idx on public.jobs (lat, lng);

-- ให้ anon/authenticated อัปเดตพิกัดได้ (ตาม policy ที่มีอยู่ของตาราง)
-- ถ้าตารางมี RLS อยู่แล้ว ไม่ต้องแก้ policy: การ PATCH lat/lng ใช้สิทธิ์เดิม
