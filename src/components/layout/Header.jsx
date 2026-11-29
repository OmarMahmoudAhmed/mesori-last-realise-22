/*
 * =====================================================
 * Header.jsx - رأس الصفحة العلوي
 * =====================================================
 *
 * الصفحة الرئيسية (Home):
 * ┌────────────────────────────────────────┐
 * │  🔔 (إشعارات)   ⚔️ (1 ضد 1)   ⚙️ (إعدادات) │
 * └────────────────────────────────────────┘
 *
 * باقي الصفحات (Quiz, Leaderboard, Profile):
 * ┌────────────────────────────────────┐
 * │  >   (رجوع)              ⚙️ (إعدادات) │
 * └────────────────────────────────────┘
 *
 * الخصائص (Props):
 * @prop showBack          {boolean} - هل نعرض زر الرجوع؟
 * @prop showNotifications {boolean} - هل نعرض جرس الإشعارات؟ (بدل زر الصوت القديم)
 * @prop showVsIcon        {boolean} - هل نعرض أيقونة "1 ضد 1" في المنتصف؟
 * @prop onBack            {function} - دالة الرجوع (اختياري)
 * =====================================================
 */

import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import NotificationBell from './NotificationBell';
import SettingsDropdown from './SettingsDropdown';

function Header({ showBack = false, showNotifications = false, showVsIcon = false, onBack = null }) {
  const { t } = useTranslation();

  const { goBack, navigateTo } = useApp();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      goBack();
    }
  };

  return (
    <header
      dir="ltr"
      className="
        grid grid-cols-3 items-center
        px-4 pb-3
        relative z-10
      "
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.5rem)' }}
    >
      {/* ===== الزر الأيسر (رجوع أو جرس الإشعارات) ===== */}
      <div className="justify-self-start">
      {showBack ? (
        <button
          onClick={handleBack}
          className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-card press-effect no-tap-highlight active:scale-95 transition-transform duration-100"
          aria-label={t('header.back')}
        >
          <i className="fi fi-rr-arrow-right" aria-hidden="true" style={{ fontSize: '22px', color: '#3D2B1F' }} />
        </button>

      ) : showNotifications ? (
        <NotificationBell />

      ) : (
        <div className="w-12 h-12" />
      )}
      </div>

      {/* ===== المنتصف: أيقونة "1 ضد 1" (الصفحة الرئيسية فقط) ===== */}
      <div className="justify-self-center">
      {showVsIcon ? (
        <button
          onClick={() => navigateTo('vs-lobby')}
          className="w-14 h-14 rounded-2xl flex items-center justify-center press-effect no-tap-highlight transition-transform duration-100"
          style={{ backgroundColor: '#7A1F1F', boxShadow: '0 4px 14px rgba(122,31,31,0.4)' }}
          aria-label={t('header.vsMode')}
        >
          <i className="fi fi-sr-sword" aria-hidden="true" style={{ fontSize: '22px', color: '#FDBA74' }} />
        </button>
      ) : (
        <div />
      )}
      </div>

      {/* ===== الزر الأيمن: الإعدادات (⚙️) ===== */}
      <div className="relative justify-self-end">
        <button
          className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-card press-effect no-tap-highlight transition-transform duration-100"
          aria-label={t('header.settings')}
          onClick={() => setIsSettingsOpen(prev => !prev)}
        >
          <i className="fi fi-rr-settings" aria-hidden="true" style={{ fontSize: '22px', color: '#3D2B1F' }} />
        </button>
        <SettingsDropdown isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      </div>
    </header>
  );
}

export default Header;