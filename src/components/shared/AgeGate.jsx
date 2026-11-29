/*
 * بوابة السن: بتظهر قبل شاشة الدخول لأي مستخدم مش مسجّل. السؤال محايد
 * ("كم عمرك؟") ومفيهوش أي تلميح للحد الأدنى. راجع src/lib/ageGate.js.
 */
import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { evaluateAge, markAgeGatePassed, markDeviceAgeBlocked } from '../../lib/ageGate';

function AgeGate({ onPassed, onBlocked }) {
  const { t } = useTranslation();
  const [age, setAge] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = evaluateAge(age);
    if (result === 'invalid') {
      setError(t('ageGate.errorNumeric'));
      return;
    }
    if (result === 'under') {
      markDeviceAgeBlocked();
      onBlocked();
      return;
    }
    markAgeGatePassed();
    onPassed();
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-6 py-10"
      style={{
        backgroundColor: '#0F2D18',
        fontFamily: "'Cairo', sans-serif",
        paddingTop: 'calc(2.5rem + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(2.5rem + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">🏺</div>
          <h1 className="text-2xl font-black mb-2" style={{ color: '#F4E2BC' }}>{t('ageGate.welcome')}</h1>
          <p className="text-sm" style={{ color: '#D9C089' }}>{t('ageGate.intro')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-3xl p-6"
          style={{ backgroundColor: '#FDF3E3', border: '1px solid rgba(200,146,42,0.25)' }}
        >
          <label className="block font-bold text-sm mb-2" style={{ color: '#3D2B1F' }}>{t('ageGate.question')}</label>
          <input
            type="number"
            inputMode="numeric"
            value={age}
            onChange={(e) => { setAge(e.target.value); setError(''); }}
            placeholder={t('ageGate.placeholder')}
            className="w-full px-4 py-3 rounded-xl text-sm font-semibold outline-none mb-4"
            style={{ backgroundColor: '#FFFFFF', border: '1px solid rgba(200,146,42,0.3)', color: '#3D2B1F' }}
          />
          {error && (
            <p className="text-sm font-semibold text-center mb-4" style={{ color: '#DC2626' }}>{error}</p>
          )}
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-bold text-white press-effect no-tap-highlight"
            style={{ backgroundColor: '#C8922A' }}
          >
            {t('common.continue')}
          </button>
        </form>
      </div>
    </div>
  );
}

export default AgeGate;
