import { supabase } from './supabaseClient';

/* يجيب التحديثات الفعالة فقط. الفلترة الحقيقية بتتم في RLS على جدول app_updates. */
export async function fetchActiveUpdates() {
  const { data, error } = await supabase
    .from('app_updates')
    .select('id, title_ar, body_ar, title_en, body_en, sort_order')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    console.error('❌ فشل تحميل التحديثات:', error);
    return [];
  }
  return data || [];
}
