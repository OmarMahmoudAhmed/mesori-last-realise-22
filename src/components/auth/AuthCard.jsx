import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { FiMail, FiLock, FiUser } from 'react-icons/fi';
import InputField, { fieldVariants } from './InputField';
import GoldenButton from './GoldenButton';
import { useApp } from '../../context/AppContext';

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1, delayChildren: 0.15 } },
};

const formTransition = {
  initial: { opacity: 0, y: 14 },
  exit: { opacity: 0, y: -12, transition: { duration: 0.2 } },
};

/**
 * AuthCard
 * البطاقة الرئيسية التي تعرض نموذج "تسجيل الدخول" أو "إنشاء حساب"
 * بحسب التبويب النشط (activeTab)، مع Stagger لظهور الحقول وانتقال ناعم عند التبديل.
 *
 * مرتبطة بـ Supabase Auth الحقيقي عبر useApp() (signIn/signUp من AppContext).
 * أزرار جوجل/فيسبوك/آبل (SocialLogin) لسه غير مفعّلة — تحتاج إعداد
 * مزوّدين خارجيين (OAuth apps) من لوحة تحكم كل مزوّد + Supabase
 * Dashboard، وده خارج نطاق هذه المهمة.
 */
const AuthCard = ({ activeTab }) => {
  const { t } = useTranslation();
  const { signIn, signUp } = useApp();

  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [signupData, setSignupData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [error,      setError]      = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLoginChange = (e) => {
    const { name, value } = e.target;
    setLoginData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSignupChange = (e) => {
    const { name, value } = e.target;
    setSignupData((prev) => ({ ...prev, [name]: value }));
  };

  /* رسائل خطأ Supabase تيجي بالإنجليزي — نترجم الشائع منها فقط */
  const translateAuthError = (message) => {
    if (!message) return t('auth.genericError');
    if (message.includes('Invalid login credentials')) return t('auth.errors.invalidCredentials');
    if (message.includes('User already registered')) return t('auth.errors.alreadyRegistered');
    if (message.includes('Password should be at least')) return t('auth.errors.passwordTooShort');
    if (message.includes('Unable to validate email')) return t('auth.errors.invalidEmail');
    return message;
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!loginData.email || !loginData.password) {
      setError(t('auth.errors.missingCredentials'));
      return;
    }

    setSubmitting(true);
    const { error: signInError } = await signIn(loginData.email.trim(), loginData.password);
    setSubmitting(false);

    if (signInError) {
      setError(translateAuthError(signInError.message));
    }
    // لو نجح: onAuthStateChange في AppContext هيحدّث session تلقائياً،
    // وApp.jsx هينقل المستخدم للصفحة المناسبة من غير أي navigate هنا
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!signupData.name.trim() || !signupData.email || !signupData.password) {
      setError(t('auth.errors.missingFields'));
      return;
    }
    if (signupData.password.length < 6) {
      setError(t('auth.errors.passwordTooShort'));
      return;
    }
    if (signupData.password !== signupData.confirmPassword) {
      setError(t('auth.errors.passwordMismatch'));
      return;
    }

    setSubmitting(true);
    const { error: signUpError, needsEmailConfirmation } = await signUp(
      signupData.email.trim(),
      signupData.password,
      signupData.name.trim()
    );
    setSubmitting(false);

    if (signUpError) {
      setError(translateAuthError(signUpError.message));
    } else if (needsEmailConfirmation) {
      setInfoMessage(t('auth.info.accountCreated'));
    }
    // لو نجح وفيه جلسة نشطة فوراً: onAuthStateChange في AppContext
    // هيحدّث session تلقائياً، وApp.jsx هينقل المستخدم للصفحة المناسبة
  };

  return (
    <div className="auth-card">
      {error && (
        <motion.p
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="auth-card__error"
          role="alert"
        >
          {error}
        </motion.p>
      )}
      {infoMessage && (
        <motion.p
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="auth-card__info"
          role="status"
        >
          {infoMessage}
        </motion.p>
      )}
      <AnimatePresence mode="wait">
        {activeTab === 'login' ? (
          <motion.form
            key="login"
            className="auth-card__form"
            onSubmit={handleLoginSubmit}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit={formTransition.exit}
          >
            <InputField
              icon={FiMail}
              type="email"
              name="email"
              placeholder={t('auth.fields.email')}
              value={loginData.email}
              onChange={handleLoginChange}
            />
            <InputField
              icon={FiLock}
              name="password"
              placeholder={t('auth.fields.password')}
              value={loginData.password}
              onChange={handleLoginChange}
              showToggle
            />

            <motion.button type="button" className="auth-card__forgot" variants={fieldVariants}>
              {t('auth.forgotPassword')}
            </motion.button>

            <motion.div className="auth-card__submit-wrap" variants={fieldVariants}>
              <GoldenButton type="submit" disabled={submitting}>
                {submitting ? t('auth.signingIn') : t('auth.startJourney')}
              </GoldenButton>
            </motion.div>
          </motion.form>
        ) : (
          <motion.form
            key="signup"
            className="auth-card__form"
            onSubmit={handleSignupSubmit}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit={formTransition.exit}
          >
            <InputField
              icon={FiUser}
              name="name"
              placeholder={t('auth.fields.fullName')}
              value={signupData.name}
              onChange={handleSignupChange}
            />
            <InputField
              icon={FiMail}
              type="email"
              name="email"
              placeholder={t('auth.fields.email')}
              value={signupData.email}
              onChange={handleSignupChange}
            />
            <InputField
              icon={FiLock}
              name="password"
              placeholder={t('auth.fields.password')}
              value={signupData.password}
              onChange={handleSignupChange}
              showToggle
            />
            <InputField
              icon={FiLock}
              name="confirmPassword"
              placeholder={t('auth.fields.confirmPassword')}
              value={signupData.confirmPassword}
              onChange={handleSignupChange}
              showToggle
            />

            <motion.div className="auth-card__submit-wrap" variants={fieldVariants}>
              <GoldenButton type="submit" disabled={submitting}>
                {submitting ? t('auth.creatingAccount') : t('auth.createAccount')}
              </GoldenButton>
            </motion.div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AuthCard;
