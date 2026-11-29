/*
 * =====================================================
 * DeleteAccountModal.jsx - تأكيد حذف الحساب نهائياً
 * =====================================================
 * مطلوب من Google Play (مسار حذف حساب داخل التطبيق). المستخدم لازم
 * يكتب كلمة "حذف" بنفسه عشان يتفعّل الزر. التنفيذ الفعلي في
 * AppContext.deleteAccount() ← Edge Function delete-user-account.
 * بعد النجاح الجلسة بتتمسح فيرجع التطبيق لصفحة الدخول تلقائياً.
 * =====================================================
 */

import { useTranslation } from 'react-i18next';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { useApp } from '../../context/AppContext';

/* كلمة التأكيد تُقرأ من الترجمة داخل المكوّن */

function DeleteAccountModal({ onClose }) {
  const { t } = useTranslation();

  const { deleteAccount } = useApp();
  const confirmWord = t('deleteAccount.confirmWord');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const canDelete = typed.trim().toLocaleUpperCase() === confirmWord.toLocaleUpperCase() && !busy;

  const handleDelete = async () => {
    if (!canDelete) return;
    setBusy(true);
    setFailed(false);
    const { error } = await deleteAccount();
    if (error) {
      console.error('❌ فشل حذف الحساب:', error);
      setFailed(true);
      setBusy(false);
    }
    // عند النجاح: الجلسة اتمسحت والتطبيق بيعرض صفحة الدخول (المودال بيتشال معاها)
  };

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[60] flex items-end justify-center"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      role="dialog" aria-modal="true" aria-label={t('deleteAccount.dialogLabel')}
    >
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }} onClick={busy ? undefined : onClose} />

      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        className="relative w-full max-w-md rounded-t-3xl p-6 max-h-[90dvh] overflow-y-auto"
        style={{
          backgroundColor: '#FDF3E3',
          fontFamily: "'Cairo', sans-serif",
          paddingBottom: 'calc(2rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div className="text-center mb-4">
          <i className="fi fi-sr-triangle-warning" aria-hidden="true" style={{ fontSize: '30px', color: '#B91C1C' }} />
          <h2 className="font-black text-base mt-2" style={{ color: '#3D2B1F' }}>{t('deleteAccount.title')}</h2>
        </div>

        <p className="text-sm leading-relaxed mb-2" style={{ color: '#3D2B1F' }}>
          {t('deleteAccount.intro')}
        </p>
        <ul className="text-sm leading-relaxed mb-4 ps-5 list-disc" style={{ color: '#3D2B1F' }}>
          <li>{t('deleteAccount.profileData')}</li>
          <li>{t('deleteAccount.progressData')}</li>
          <li>{t('deleteAccount.socialData')}</li>
        </ul>

        <label htmlFor="delete-confirm" className="block text-xs font-bold mb-1.5" style={{ color: '#6B4A1F' }}>
          {t('deleteAccount.confirmHint', { word: confirmWord })}
        </label>
        <input
          id="delete-confirm"
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={busy}
          autoComplete="off"
          autoCorrect="off"
          className="w-full p-3 rounded-xl text-base outline-none"
          style={{ backgroundColor: 'white', border: '1px solid rgba(185,28,28,0.4)', color: '#3D2B1F' }}
        />

        {failed && (
          <p role="alert" className="text-xs font-bold text-center mt-3" style={{ color: '#B91C1C' }}>
            {t('deleteAccount.failed')}
          </p>
        )}

        <div className="flex gap-3 mt-5">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 py-3 rounded-xl font-bold"
            style={{ backgroundColor: '#F3F4F6', color: '#4B5563' }}
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleDelete}
            disabled={!canDelete}
            className="flex-1 py-3 rounded-xl font-bold text-white"
            style={{ backgroundColor: canDelete ? '#B91C1C' : '#C98B8B' }}
          >
            {busy ? t('deleteAccount.deleting') : t('deleteAccount.delete')}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

export default DeleteAccountModal;
