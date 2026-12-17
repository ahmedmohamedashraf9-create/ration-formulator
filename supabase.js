// اتصال Supabase (اختياري). إذا لم تكن المتغيرات موجودة في .env يفتح التطبيق كنسخة تجريبية مفتوحة.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

// تُقرأ بيانات الدفع من .env فقط، ولا يوجد أي رقم مكتوب في الكود:
// وإذا لم يكن هناك رقم مضبوط، تُفيد نافذة الاشتراك بأن الرقم سيُوفَّر من الإدارة.
const clean = (v) => String(v ?? '').trim();

export const PAYMENT = {
  number: clean(import.meta.env.VITE_PAYMENT_NUMBER),
  methods: clean(import.meta.env.VITE_PAYMENT_METHODS) || 'فودافون كاش / إنستاباي',
  contact: clean(import.meta.env.VITE_CONTACT_WHATSAPP),
  price: clean(import.meta.env.VITE_SUBSCRIPTION_PRICE),
};

export const hasPaymentNumber = PAYMENT.number.length > 0;
export const hasContact = PAYMENT.contact.length > 0;
