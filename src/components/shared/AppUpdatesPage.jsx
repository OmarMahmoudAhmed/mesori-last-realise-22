/*
 * =====================================================
 * AppUpdatesPage.jsx - صفحة "تحديثات ميسوري"
 * =====================================================
 * تظهر فوق الشاشة الحالية لما يكون فيه تحديثات مش مقروءة.
 * المحتوى بيجي من جدول app_updates في Supabase، والعرض بيتبع لغة الجهاز.
 */
import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { pickUpdateText, isEnglish } from '../../lib/appUpdatesCore';

export default function AppUpdatesPage({ updates, onClose }) {
  const { i18n } = useTranslation();
  if (!updates || updates.length === 0) return null;
  const en = isEnglish(i18n.language);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-updates-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-5"
      style={{
        background: 'rgba(61,43,31,.55)',
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
      }}
    >
      <div
        dir={en ? 'ltr' : 'rtl'}
        className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl p-5"
        style={{ background: '#FFF8EA', color: '#3D2B1F', border: '2px solid #C8922A' }}
      >
        <h2 id="app-updates-title" className="text-xl font-black text-center mb-4">
          {en ? 'Mesori updates' : 'تحديثات ميسوري'}
        </h2>

        <ul className="space-y-3">
          {updates.map((u) => {
            const text = pickUpdateText(u, i18n.language);
            return (
              <li key={u.id} className="rounded-xl p-3" style={{ background: '#F4E2BC' }}>
                <p className="font-bold">{text.title}</p>
                {text.body && <p className="text-sm mt-1 whitespace-pre-line">{text.body}</p>}
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-full py-3 font-bold"
          style={{ background: 'linear-gradient(#E0B451,#C8922A)', color: '#3D2B1F' }}
        >
          {en ? 'Got it' : 'تمام'}
        </button>
      </div>
    </motion.div>
  );
}
