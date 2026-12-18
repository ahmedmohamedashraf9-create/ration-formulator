// الخلطات المحفوظة (My Rations) — Supabase فقط، وكل صف مربوط بصاحبه بـRLS.
import { supabase, isSupabaseConfigured } from './supabase.js';

export const SAVED_LIMIT = 30;

export class RationsUnavailable extends Error {
  constructor() {
    super('unavailable');
    this.name = 'RationsUnavailable';
  }
}

const isMissingTable = (error) => {
  const code = String(error?.code || '');
  const msg = String(error?.message || error?.details || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    Number(error?.status) === 404 ||
    /schema cache/i.test(msg) ||
    /could not find the table/i.test(msg) ||
    /does not exist/i.test(msg) ||
    /relation .* does not exist/i.test(msg)
  );
};

const guard = () => {
  if (!isSupabaseConfigured || !supabase) throw new RationsUnavailable();
  return supabase;
};

const fail = (error) => {
  if (isMissingTable(error)) throw new RationsUnavailable();
  throw new Error(String(error?.message || error));
};

export async function listRations() {
  const sb = guard();
  const { data, error } = await sb
    .from('saved_rations')
    .select('id, name, category_id, governorate, summary, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(SAVED_LIMIT);
  if (error) fail(error);
  return data ?? [];
}

export async function countRations() {
  const sb = guard();
  const { count, error } = await sb.from('saved_rations').select('id', { count: 'exact', head: true });
  if (error) fail(error);
  return count ?? 0;
}

export async function getRation(id) {
  const sb = guard();
  const { data, error } = await sb.from('saved_rations').select('*').eq('id', id).maybeSingle();
  if (error) fail(error);
  return data ?? null;
}

export async function createRation(payload) {
  const sb = guard();
  const { data: userData, error: userError } = await sb.auth.getUser();
  if (userError) fail(userError);
  const user = userData?.user;
  if (!user) throw new Error('unauthenticated');
  const { data, error } = await sb
    .from('saved_rations')
    .insert({
      user_id: user.id,
      name: payload.name,
      category_id: payload.category_id,
      governorate: payload.governorate || null,
      ingredient_prices: payload.ingredient_prices ?? {},
      enabled_ingredients: payload.enabled_ingredients ?? [],
      settings: payload.settings ?? {},
      summary: payload.summary ?? {},
    })
    .select('id')
    .single();
  if (error) fail(error);
  return data?.id ?? null;
}

export async function renameRation(id, name) {
  const sb = guard();
  const { error } = await sb.from('saved_rations').update({ name }).eq('id', id);
  if (error) fail(error);
}

export async function deleteRation(id) {
  const sb = guard();
  const { error } = await sb.from('saved_rations').delete().eq('id', id);
  if (error) fail(error);
}
