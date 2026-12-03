/*
 * =====================================================
 * App.jsx - المكوّن الجذر للتطبيق
 * =====================================================
 *
 * هذا الملف هو "محطة التوزيع" الرئيسية.
 * يقوم بـ:
 * 1. تغليف التطبيق بـ AppProvider (مزود البيانات)
 * 2. اختيار الصفحة الصحيحة للعرض حسب currentPage
 *
 * هيكل المكوّنات:
 * ┌─────────────────────────────────────────┐
 * │  AppProvider (مزود البيانات العامة)     │
 * │  └── AppContent                         │
 * │       ├── (غير مسجّل دخول) → LoginPage  │
 * │       ├── (لسه ما اختارش بياناته) →     │
 * │       │        OnboardingPage           │
 * │       └── (جاهز) → الصفحات المعتادة:    │
 * │            HomePage / QuizGroupPage /   │
 * │            QuizPage / LeaderboardPage / │
 * │            ProfilePage                  │
 * └─────────────────────────────────────────┘
 *
 * لماذا AppContent منفصل عن App؟
 * ─────────────────────────────────────────────
 * useApp() يجب استخدامه داخل AppProvider.
 * إذا كتبنا useApp() مباشرة في App() فسنحصل على خطأ
 * لأن AppProvider لم يُهيَّأ بعد عند تنفيذ App().
 * الحل: وضع منطق القراءة (useApp) في AppContent
 * ومنطق التهيئة (AppProvider) في App.
 * =====================================================
 */

import React, { useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';

/* استيراد مزود البيانات والـ Hook */
import { AppProvider, useApp } from './context/AppContext';
import { setSoundEnabled } from './lib/sounds';
import { isNative } from './lib/platform';
import IosWebExtras from './components/shared/IosWebExtras';
import WebAnalyticsTracker from './components/shared/WebAnalyticsTracker';
import { scheduleInactivityReminder, cancelInactivityReminder } from './lib/notifications';
import { fetchActiveUpdates } from './lib/appUpdates';
import { filterUnseen, readSeenIds, markUpdatesSeen } from './lib/appUpdatesCore';
import AppUpdatesPage from './components/shared/AppUpdatesPage';

/* استيراد جميع الصفحات */
import LoginPage        from './pages/LoginPage';
import OnboardingPage   from './pages/OnboardingPage';
import HomePage        from './pages/HomePage';
import QuizGroupPage   from './pages/QuizGroupPage';
import QuizPage        from './pages/QuizPage';
import LeaderboardPage from './pages/LeaderboardPage';
import ProfilePage     from './pages/ProfilePage';
import VsLobbyPage         from './pages/VsLobbyPage';
import VsMatchPage         from './pages/VsMatchPage';
import DeveloperInfoPage   from './pages/DeveloperInfoPage';
import LoadingAnkh          from './components/shared/LoadingAnkh';

/*
 * شاشة تحميل بسيطة أثناء فحص الجلسة/البروفايل
 * ⬅️ كانت إيموجي 🏺 ثابت (شكله بيختلف حسب نظام التشغيل/المتصفح)،
 *   استُبدلت بعنخ SVG متحرك (نفس هوية شعار التطبيق) بتوهّج ولمعة
 *   ذهبية، بدل تدوير كامل (شكل العنخ غير متماثل).
 * ⬅️ min-h-screen (=100vh) كانت بتُقصّ جزء من الشاشة على متصفحات
 *   الموبايل — نفس الباگ اللي اتصلّح في AppWrapper سابقاً، فات هنا
 *   واتصلّح دلوقتي.
 */
function SplashLoader() {
  return (
    <div
      className="min-h-dvh w-full flex items-center justify-center"
      style={{ backgroundColor: '#0F2D18' }}
    >
      <LoadingAnkh size={72} />
    </div>
  );
}

/*
 * AppContent - المكوّن الداخلي
 * يقرأ currentPage من Context ويعرض الصفحة المناسبة
 *
 * switch/case = بنية شرطية تُقارن قيمة currentPage
 * مع قيم ثابتة وتُعيد الصفحة المقابلة
 */
/* مسار غير المسجّلين: شاشة الدخول مباشرة */
function LoggedOutFlow() {
  return <LoginPage />;
}

function AppContent() {

  const { currentPage, session, authLoading, profileLoading, userProfile, isSoundOn, goBack, navHistory } = useApp();

  /* تحديثات ميسوري: بتتحمّل مرة لكل فتحة للتطبيق، ولو فيه تحديث مش مقروء بيظهر فوق الشاشة */
  const [pendingUpdates, setPendingUpdates] = useState([]);
  const onboardingDone = !!userProfile?.onboardingCompleted;
  useEffect(() => {
    if (!session || !onboardingDone) return;
    let cancelled = false;
    fetchActiveUpdates().then((rows) => {
      if (cancelled) return;
      const unseen = filterUnseen(rows, readSeenIds());
      if (unseen.length) {
        // بيتعلّم مقروء وقت ما يظهر، مش وقت الضغط على "تمام"
        markUpdatesSeen(unseen.map((u) => u.id));
        setPendingUpdates(unseen);
      }
    });
    return () => { cancelled = true; };
  }, [session, onboardingDone]);
  const closeUpdates = () => setPendingUpdates([]);

  /* أي تغيير في مفتاح الصوت من الإعدادات (SettingsDropdown) يتطبّق
     فوراً على كل الأصوات الجديدة اللي هتتشغّل من sounds.js */
  useEffect(() => {
    setSoundEnabled(isSoundOn);
  }, [isSoundOn]);

  /*
   * تذكير عدم النشاط (48 ساعة):
   * لما التطبيق يروح للخلفية (المستخدم قفل أو غيّر تطبيق) بنجدول
   * إشعار محلي بعد 48 ساعة. لو رجع فتح التطبيق قبل كده، بنلغي
   * الإشعار المجدول فوراً — عشان كده الشرط بـ session: من غير
   * تسجيل دخول مفيش داعي نزعج حد بتذكير رجوع لتطبيق ما دخلوش أصلاً.
   */
  useEffect(() => {
    if (!session) return;

    const listenerPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        cancelInactivityReminder();
      } else {
        scheduleInactivityReminder();
      }
    });

    return () => {
      listenerPromise.then((listener) => listener.remove());
    };
  }, [session]);

  /*
   * زر الرجوع في أندرويد: يرجع داخل التطبيق أولاً، ويخرج من التطبيق فقط
   * عندما تكون الصفحة الأولى (navHistory طولها 1).
   */
  useEffect(() => {
    const listenerPromise = CapacitorApp.addListener('backButton', () => {
      if (navHistory.length > 1) {
        goBack();
      } else {
        CapacitorApp.exitApp();
      }
    });
    return () => {
      listenerPromise.then((listener) => listener.remove());
    };
  }, [goBack, navHistory]);

  /*
   * زر/إيماءة الرجوع على الويب (iPhone: السحب من الحافة، أو زر الرجوع في المتصفح):
   * نفس سلوك زر الرجوع في الأندرويد — يرجع صفحة داخل التطبيق، ويخرج فقط من الصفحة الأولى.
   * بنسبق مدخل تاريخ "حارس" عشان الرجوع يقع داخل التطبيق بدل ما يغادره.
   * (على Capacitor ده مش بيشتغل: backButton الأصلي فوق هو اللي بيتولّى).
   */
  const navLenRef = useRef(navHistory.length);
  const goBackRef = useRef(goBack);
  useEffect(() => { navLenRef.current = navHistory.length; }, [navHistory]);
  useEffect(() => { goBackRef.current = goBack; }, [goBack]);
  useEffect(() => {
    if (isNative()) return undefined;
    const pushGuard = () => { try { window.history.pushState({ mesori: true }, ''); } catch { /* غير متاح */ } };
    pushGuard();
    const onPop = () => {
      if (navLenRef.current > 1) {
        goBackRef.current();
        pushGuard();
      } else {
        window.history.back(); // الصفحة الأولى: نخرج فعلاً (زي الأندرويد)
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  /*
   * بوابة تسجيل الدخول: بالترتيب —
   * 1) لسه بنفحص هل فيه جلسة محفوظة أصلاً؟ (لحظة واحدة عند فتح التطبيق)
   * 2) مفيش جلسة → صفحة الدخول/التسجيل
   * 3) فيه جلسة بس البروفايل لسه بيتحمّل → نفس شاشة التحميل
   * 4) البروفايل اتحمّل بس لسه ما اختارش اسمه/عمره/شخصيته → Onboarding
   * 5) كل حاجة جاهزة → التطبيق المعتاد
   */
  if (authLoading) return <SplashLoader />;
  if (!session) return <LoggedOutFlow />;
  if (profileLoading) return <SplashLoader />;
  if (!userProfile.onboardingCompleted) return <OnboardingPage />;

  /*
   * router بسيط مبني على switch/case
   * في المستقبل مع Next.js:
   * → كل صفحة ستكون ملف مستقل في مجلد /app
   * → مثل: /app/home/page.jsx, /app/quiz/page.jsx
   * → والتوجيه يكون بـ router.push('/home') بدلاً من navigateTo('home')
   */
  const renderPage = () => {
    switch (currentPage) {

      case 'home':
        /* الصفحة الرئيسية - الشاشة الأولى */
        return <HomePage />;

      case 'quiz-group':
        /* قائمة مراحل المستوى المحدد */
        return <QuizGroupPage />;

      case 'quiz':
        /* الاختبار الفعلي لمرحلة محددة */
        return <QuizPage />;

      case 'leaderboard':
        /* قائمة المتصدرين */
        return <LeaderboardPage />;

      case 'profile':
        /* الملف الشخصي والإحصائيات */
        return <ProfilePage />;

      case 'vs-mode':
        /* توافقاً مع أي رابط قديم يشاور على vs-mode (زرار Header) */
      case 'vs-lobby':
        /* بوابة نمط 1 ضد 1: عشوائي أو دعوة صديق */
        return <VsLobbyPage />;

      case 'vs-match':
        /* شاشة اللعب الفعلي (أو قبول/رفض دعوة) لمباراة محددة */
        return <VsMatchPage />;

      case 'developer-info':
        /* عن المطوّر (من قائمة الإعدادات) */
        return <DeveloperInfoPage />;

      default:
        /*
         * في حال وجود صفحة غير معروفة (لا يجب أن يحدث)
         * نعرض الصفحة الرئيسية كـ fallback
         */
        return <HomePage />;
    }
  };

  return (
    <>
      {renderPage()}
      <AppUpdatesPage updates={pendingUpdates} onClose={closeUpdates} />
    </>
  );
}


/*
 * App - المكوّن الجذر النهائي
 * يُغلّف كل شيء بـ AppProvider
 *
 * هذا المكوّن هو ما يُصدَّر ويُستخدم في main.jsx
 */
function App() {
  return (
    /*
     * AppProvider يجب أن يحتضن جميع المكوّنات التي
     * تستخدم useApp() - أي الجميع تقريباً
     */
    <AppProvider>
      <AppContent />
      <IosWebExtras />
      <WebAnalyticsTracker />
    </AppProvider>
  );
}

export default App;
