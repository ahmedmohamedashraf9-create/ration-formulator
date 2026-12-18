// لوحة الإدارة — طبقة البيانات. كل الحماية الحقيقية في قاعدة البيانات (دوال admin_* تفحص is_admin).
import { supabase, isSupabaseConfigured } from './supabase.js';
import { ingredients } from '../data/index.js';

export const PLAN_LABELS = {
  monthly: 'شهري',
  yearly: 'سنوي',
  lifetime: 'مدى الحياة',
  null: 'بدون خطة',
};

export const PROFILE_FILTERS = [
  { id: 'all', label: 'الكل' },
  { id: 'active', label: 'نشط' },
  { id: 'expiring_7d', label: 'ينتهي قريباً' },
  { id: 'expired', label: 'منتهي' },
  { id: 'trial', label: 'تجربة' },
  { id: 'vets', label: 'أطباء موثّقون' },
  { id: 'admins', label: 'أدمن' },
];

export const REPORT_STATUSES = [
  { id: 'pending', label: 'بانتظار المراجعة' },
  { id: 'approved', label: 'معتمد' },
  { id: 'rejected', label: 'مرفوض' },
  { id: 'all', label: 'الكل' },
];

export const ANNOUNCEMENT_TYPES = [
  { id: 'info', label: 'معلومة' },
  { id: 'warning', label: 'تنبيه' },
  { id: 'offer', label: 'عرض' },
];

export const LINK_TABS = [
  { id: '', label: 'بدون رابط' },
  { id: 'calc', label: 'الحاسبة' },
  { id: 'consult', label: 'الاستشارات' },
  { id: 'radar', label: 'الرادار والتقويم الوقائي' },
  { id: 'saved', label: 'خلطاتي' },
  { id: 'refs', label: 'المراجع والشفافية' },
];

const ingredientNames = new Map(ingredients.map((i) => [i.id, i.name]));

export const ingredientName = (id) => ingredientNames.get(id) || id;

/* ── هل الحساب أدمن؟ (قراءة صفّه هو فقط، محكومة بـ RLS) ───────────────── */
export async function fetchIsAdmin(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return false;
  try {
    const { data, error } = await supabase.from('profiles').select('is_admin').eq('id', userId).maybeSingle();
    if (error || !data) return false;
    return data.is_admin === true;
  } catch {
    return false;
  }
}

const arError = (error) => {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (code === '42501' || /forbidden/i.test(msg)) return 'هذا الحساب لا يملك صلاحية إدارية.';
  if (/user_not_found/i.test(msg)) return 'المستخدم غير موجود.';
  if (/report_not_found/i.test(msg)) return 'البلاغ غير موجود.';
  if (/cannot_cancel_admin/i.test(msg)) return 'لا يمكن إلغاء اشتراك حساب إداري.';
  if (/cannot_change_own_admin/i.test(msg)) return 'ما ينفعش تغيّر صلاحيتك بنفسك.';
  if (/last_admin/i.test(msg)) return 'ما ينفعش تشيل آخر أدمن في النظام.';
  if (/invalid_(plan|action)/i.test(msg)) return 'العملية غير مدعومة.';
  if (/note_too_long/i.test(msg)) return 'الملاحظة أطول من 300 حرف.';
  if (/does not exist|could not find the function|schema cache/i.test(msg))
    return 'خدمة الإدارة غير مفعّلة بعد على قاعدة البيانات.';
  return msg || 'تعذّر تنفيذ العملية.';
};

async function rpc(fn, args) {
  if (!isSupabaseConfigured || !supabase) return { error: 'الاتصال بقاعدة البيانات غير مضبوط.' };
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return { error: arError(error) };
    return { data };
  } catch (err) {
    return { error: arError(err) };
  }
}

/* ── استدعاءات الدوال الإدارية ───────────────────────────────────────── */
export const adminOverview = () => rpc('admin_get_overview');
export const adminProfiles = (search = '', filter = 'all') =>
  rpc('admin_list_profiles', { p_search: search, p_filter: filter });
export const adminActivate = (userId, plan, days = null) =>
  rpc('admin_activate_subscription', { p_user_id: userId, p_plan: plan, p_days_override: days });
export const adminSetVet = (userId, verified) =>
  rpc('admin_set_verified_vet', { p_user_id: userId, p_verified: verified });
export const adminUpdateNote = (userId, note) => rpc('admin_update_note', { p_user_id: userId, p_note: note });
export const adminReports = (status = 'pending', governorate = '') =>
  rpc('admin_list_outbreak_reports', { p_status: status, p_governorate: governorate });
export const adminModerate = (reportId, action) =>
  rpc('admin_moderate_outbreak_report', { p_report_id: reportId, p_action: action });
export const adminPriceInsights = (days = 30, governorate = '') =>
  rpc('admin_get_price_insights', { p_days: days, p_governorate: governorate });
export const adminUpdateAnnouncement = (enabled, text, type, linkTab) =>
  rpc('admin_update_announcement', {
    p_enabled: enabled,
    p_text: text,
    p_type: type,
    p_link_tab: linkTab,
  });
export const adminAuditLog = (limit = 50) => rpc('admin_list_audit_log', { p_limit: limit });
export const adminIsSuper = () => rpc('admin_is_super');
export const adminSetAdmin = (userId, isAdmin) =>
  rpc('admin_set_admin', { p_user_id: userId, p_is_admin: isAdmin });

/* ── إعلان الموقع: قراءة عامة لصف announcement فقط ────────────────────── */
export async function fetchAnnouncement() {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.from('site_settings').select('value').eq('key', 'announcement').maybeSingle();
    if (error || !data?.value) return null;
    const v = data.value;
    if (!v.enabled || !String(v.text || '').trim()) return null;
    return {
      enabled: true,
      text: String(v.text),
      type: ['info', 'warning', 'offer'].includes(v.type) ? v.type : 'info',
      link_tab: typeof v.link_tab === 'string' ? v.link_tab : '',
    };
  } catch {
    return null;
  }
}

/* ── تصدير CSV بترميز UTF-8 مع BOM (لعرض العربي في Excel) ─────────────── */
export function downloadCsv(filename, headers, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ── تنسيقات مساعدة ─────────────────────────────────────────────────── */
export const fmtDate = (value) => {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(value),
    );
  } catch {
    return '—';
  }
};

export const fmtDateTime = (value) => {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return '—';
  }
};

export const money = (n) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0));
