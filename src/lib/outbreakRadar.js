// الرادار والتقويم الوقائي — طبقة البيانات والحسابات المساعدة.
// كل قراءة/كتابة هنا محكومة بـ RLS في قاعدة البيانات؛ الواجهة لا تعتمد على نفسها في الحماية.
import { supabase, isSupabaseConfigured } from './supabase.js';
import { GOVERNORATES } from './reportMeta.js';

export { GOVERNORATES };

/* ── أسماء الأشهر والفصول ─────────────────────────────────────────────── */
export const MONTHS = [
  { n: 1, name: 'يناير', season: 'winter' },
  { n: 2, name: 'فبراير', season: 'winter' },
  { n: 3, name: 'مارس', season: 'spring' },
  { n: 4, name: 'أبريل', season: 'spring' },
  { n: 5, name: 'مايو', season: 'spring' },
  { n: 6, name: 'يونيو', season: 'summer' },
  { n: 7, name: 'يوليو', season: 'summer' },
  { n: 8, name: 'أغسطس', season: 'summer' },
  { n: 9, name: 'سبتمبر', season: 'autumn' },
  { n: 10, name: 'أكتوبر', season: 'autumn' },
  { n: 11, name: 'نوفمبر', season: 'autumn' },
  { n: 12, name: 'ديسمبر', season: 'winter' },
];

export const SEASON_LABELS = {
  winter: 'الشتاء',
  spring: 'الربيع',
  summer: 'الصيف',
  autumn: 'الخريف',
};

export const monthName = (n) => MONTHS.find((m) => m.n === Number(n))?.name ?? '';

/* ── قوائم النموذج (مطابقة لقيم قاعدة البيانات) ──────────────────────── */
export const DISEASES = [
  { id: 'fmd', label: 'الحمى القلاعية' },
  { id: 'lsd', label: 'الجلد العقدي' },
  { id: 'respiratory', label: 'نزلات وأمراض تنفسية' },
  { id: 'three_day_fever', label: 'حمى الثلاث أيام' },
  { id: 'diarrhea', label: 'نزلات معوية / إسهال' },
  { id: 'mastitis', label: 'التهاب الضرع' },
  { id: 'other', label: 'اشتباه آخر' },
];

export const APPROX_CASES = [
  { id: '1-5', label: 'من 1 إلى 5 حالات' },
  { id: '6-20', label: 'من 6 إلى 20 حالة' },
  { id: '20+', label: 'أكثر من 20 حالة' },
];

export const diseaseLabel = (id) => DISEASES.find((d) => d.id === id)?.label ?? 'اشتباه غير محدد';
export const casesLabel = (id) => APPROX_CASES.find((c) => c.id === id)?.label ?? '';

export const MODERATION_LABELS = {
  pending: { label: 'قيد المراجعة', tone: 'gold' },
  approved: { label: 'معتمد', tone: 'brand' },
  rejected: { label: 'مرفوض', tone: 'neutral' },
};

/* ── رقم واتساب الاستشارات: من متغير البيئة فقط (لا رقم مكتوب في الكود) ── */
const CONSULT_NUMBER = String(import.meta.env.VITE_CONSULT_WHATSAPP ?? '').replace(/[^\d]/g, '');
export const CONSULT_READY = CONSULT_NUMBER.length >= 8;

/** رابط واتساب برسالة جاهزة؛ يرجع null لو الرقم غير مضبوط في البيئة. */
export function whatsappLink(text) {
  if (!CONSULT_READY) return null;
  return `https://wa.me/${CONSULT_NUMBER}?text=${encodeURIComponent(text)}`;
}

/* ── حساب المسافة على المتصفح فقط (لا يُرسل موقع المربي لأي سيرفر) ───── */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (v) => (Number(v) * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2) - toRad(lat1);
  const dLng = toRad(lng2) - toRad(lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** تقريب الإحداثيات لمنزلتين عشريتين (~1.1 كم) — قبل العرض وقبل الإرسال. */
export const roundCoord = (value) => Math.round(Number(value) * 100) / 100;

/* ── هل الخطأ معناه أن الجدول/الدالة لم تُنفَّذ في Supabase بعد؟ ───────── */
const MISSING_CODES = new Set(['PGRST202', 'PGRST205', '42P01', '42883', 'PGRST204', 'PGRST116']);
export function isBackendMissing(error) {
  if (!error) return false;
  if (MISSING_CODES.has(String(error.code || ''))) return true;
  const msg = String(error.message || '').toLowerCase();
  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

/* ── التنبيهات الوبائية المعتمدة (آخر 30 يوماً) ───────────────────────── */
/**
 * ترجع { rows, state } حيث state:
 *   'ok'        — فيه بلاغات معتمدة
 *   'empty'     — لا توجد بلاغات معتمدة حالياً
 *   'missing'   — الجدول/الدالة غير موجودين بعد في Supabase
 *   'offline'   — تعذّر الوصول (شبكة أو إعداد ناقص)
 */
export async function fetchApprovedAlerts(days = 30) {
  if (!isSupabaseConfigured || !supabase) return { rows: [], state: 'missing' };
  try {
    const { data, error } = await supabase.rpc('get_approved_outbreak_alerts', { p_days: days });
    if (error) return { rows: [], state: isBackendMissing(error) ? 'missing' : 'offline' };
    const rows = Array.isArray(data) ? data : [];
    return { rows, state: rows.length ? 'ok' : 'empty' };
  } catch {
    return { rows: [], state: 'offline' };
  }
}

/* ── حالة توثيق الطبيب ────────────────────────────────────────────────── */
export async function fetchVetStatus(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return false;
  try {
    const { data, error } = await supabase.from('profiles').select('is_verified_vet').eq('id', userId).maybeSingle();
    if (error || !data) return false;
    return data.is_verified_vet === true;
  } catch {
    return false;
  }
}

/* ── آخر تحديثات الطبيب نفسه وحالتها ─────────────────────────────────── */
export async function fetchMyReports(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return [];
  try {
    const { data, error } = await supabase
      .from('outbreak_reports')
      .select('id, governorate, district, status_type, disease_category, approx_cases, moderation_status, created_at')
      .eq('reporter_id', userId)
      .order('created_at', { ascending: false })
      .limit(8);
    if (error) return [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/* ── إرسال تحديث شهري للمراجعة ───────────────────────────────────────── */
/**
 * الحماية الحقيقية في RLS: الإدخال مسموح فقط لطبيب موثّق وباسمه هو.
 * هنا نجهّز الحمولة ونقرّب الإحداثيات قبل الإرسال.
 */
export async function submitOutbreakReport(userId, input) {
  if (!isSupabaseConfigured || !supabase) return { error: 'الاتصال بقاعدة البيانات غير مضبوط.' };
  if (!userId) return { error: 'سجّل الدخول أولاً.' };

  const suspected = input.statusType === 'suspected_outbreak';
  const hasZone =
    input.zoneLat != null &&
    input.zoneLng != null &&
    Number.isFinite(Number(input.zoneLat)) &&
    Number.isFinite(Number(input.zoneLng));

  const payload = {
    reporter_id: userId,
    governorate: String(input.governorate || '').trim(),
    district: String(input.district || '').trim() || null,
    status_type: input.statusType,
    disease_category: suspected ? input.diseaseCategory || null : null,
    approx_cases: suspected ? input.approxCases || null : null,
    notes: String(input.notes || '').trim().slice(0, 300) || null,
    zone_lat: hasZone ? roundCoord(input.zoneLat) : null,
    zone_lng: hasZone ? roundCoord(input.zoneLng) : null,
    zone_radius_km: Number(input.zoneRadiusKm) > 0 ? Number(input.zoneRadiusKm) : 5,
  };

  if (!payload.governorate) return { error: 'اختر المحافظة أولاً.' };
  if (suspected && !payload.disease_category) return { error: 'حدّد نوع الاشتباه.' };
  if (payload.notes && payload.notes.length > 300) return { error: 'الملاحظة أطول من 300 حرف.' };

  try {
    const { error } = await supabase.from('outbreak_reports').insert(payload);
    if (error) {
      if (isBackendMissing(error)) return { error: 'service_unavailable' };
      const msg = String(error.message || '');
      if (error.code === '42501' || msg.toLowerCase().includes('row-level security'))
        return { error: 'الحساب غير موثّق كطبيب بيطري، لذلك لا يمكن إرسال التحديث.' };
      return { error: msg || 'تعذّر إرسال التحديث.' };
    }
    return { error: null };
  } catch {
    return { error: 'تعذّر إرسال التحديث حالياً.' };
  }
}
