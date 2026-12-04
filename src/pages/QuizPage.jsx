/*
 * =====================================================
 * QuizPage.jsx - صفحة الاختبار الفعلي
 * =====================================================
 *
 * هذه الصفحة تظهر عند الضغط على "ابدأ" في QuizGroupPage.
 * تعرض أسئلة المرحلة المحددة واحداً تلو الآخر:
 *
 * ┌─────────────────────────────────────────────────┐
 * │  <رجوع                              [إعدادات]   │
 * │        [Level 1]  🏜️ البدايات                   │
 * │        السؤال 3 من 10        2 إجابة صحيحة       │
 * │        ██████████░░░░░░░░░░░░░░░░░░░░           │
 * │  ┌───────────────────────────────────────────┐  │
 * │  │        ما هو النهر الذي قامت حوله...       │  │
 * │  └───────────────────────────────────────────┘  │
 * │  ┌───────────────────────────────────────────┐  │
 * │  │  نهر الفرات                                │  │
 * │  ├───────────────────────────────────────────┤  │
 * │  │  نهر النيل                          ✓      │  │  ← بعد الإجابة
 * │  ├───────────────────────────────────────────┤  │
 * │  │  نهر دجلة                                  │  │
 * │  └───────────────────────────────────────────┘  │
 * │  💬 إجابة صحيحة! ... (معلومة إضافية)            │
 * │  [       السؤال التالي        →]               │
 * └─────────────────────────────────────────────────┘
 *
 * بعد آخر سؤال تظهر شاشة النتيجة النهائية بدلاً من ذلك:
 * الدرجة + النقاط المكتسبة + إعادة المحاولة / العودة للمراحل.
 *
 * من أين تأتي بيانات هذه الصفحة؟
 * ─────────────────────────────────────────────
 * pageData = { levelId, stageId } تُمرَّر من QuizGroupPage عبر:
 * navigateTo('quiz', { levelId, stageId })
 *
 * أسئلة كل مرحلة تُقرأ من Supabase (جدول questions) باستخدام stage_id.
 * لو مرحلة معينة لسه مفيش لها أسئلة في قاعدة البيانات، تظهر شاشة
 * "غير متاح بعد" بدل أي خطأ في الكود.
 *
 * حساب النقاط:
 * ─────────────────────────────────────────────
 * نقاط كل سؤال = (أقصى نقاط المستوى ÷ عدد مراحله) ÷ عدد أسئلة
 * المرحلة. بأرقام المستوى 1 الحالية: (100 ÷ 5) ÷ 10 = 2 نقطة
 * لكل إجابة صحيحة. الحساب ديناميكي من levels.js، مش رقم ثابت،
 * فلو غيّرت maxPoints أو عدد الأسئلة هيتحدّث تلقائياً.
 *
 * ملاحظة تصميم: هذه الصفحة لا تعرض BottomNav عمداً — الهدف
 * تركيز المستخدم أثناء الاختبار ومنع خروجه بالخطأ عبر أزرار
 * التنقل السفلي بدون تحذير. زر "رجوع" في الهيدر هو المخرج
 * الوحيد أثناء الأسئلة، وهو محمي بنافذة تأكيد (showExitConfirm)
 * حتى لا يفقد المستخدم تقدمه بضغطة واحدة بالخطأ.
 *
 * الانتقال بين المراحل والمستويات:
 * ─────────────────────────────────────────────
 * عند إكمال آخر سؤال، تُستدعى completeStage() من AppContext
 * (بدلاً من addPoints() فقط كما كان سابقاً). هذه الدالة:
 * - تُعلّم المرحلة كمكتملة، وتفتح المرحلة التالية تلقائياً
 * - لو كانت آخر مرحلة في المستوى، تفتح المستوى التالي بالكامل
 * - تُرجع أين تقع "المرحلة التالية" بالضبط، فتظهر شاشة النتيجة
 *   زر "المرحلة التالية →" يأخذ المستخدم إليها مباشرة دون
 *   الحاجة للرجوع لقائمة المراحل يدوياً في كل مرة
 * =====================================================
 */

import { useTranslation } from 'react-i18next';
import React, { useState, useEffect } from 'react';
import AppWrapper        from '../components/layout/AppWrapper';
import Header            from '../components/layout/Header';
import ExplorerCharacter from '../components/shared/ExplorerCharacter';
import { useApp }        from '../context/AppContext';
import { supabase }      from '../lib/supabaseClient';import { getContentLanguage } from '../i18n/content';

import { playSound }     from '../lib/sounds';
import { maybeShowInterstitial } from '../lib/ads';
// import RewardedAdButton from '../components/shared/RewardedAdButton'; // معلّق مؤقتاً
import { shuffleArray } from '../lib/shuffle';
import { serverErrorText } from '../lib/serverErrors';


/*
 * AnswerOption - زر اختيار واحد من اختيارات السؤال
 * ─────────────────────────────────────────────
 * أربع حالات بصرية ممكنة (state):
 *   'default'   → لسه ماحدش اختار (أبيض عادي)
 *   'correct'   → هذا هو الاختيار الصحيح (يظهر دائماً أخضر بعد الإجابة)
 *   'incorrect' → هذا ما اختاره المستخدم وكان غلط (أحمر)
 *   'dimmed'    → اختيار آخر غير مُختار وغير صحيح (باهت)
 */
function AnswerOption({ text, state, onClick, disabled }) {

  const stateStyles = {
    default:   { bg: '#FFFFFF',                border: 'rgba(200,146,42,0.3)', text: '#3D2B1F', opacity: 1    },
    correct:   { bg: 'rgba(45,106,63,0.1)',     border: '#2D6A3F',              text: '#2D6A3F', opacity: 1    },
    incorrect: { bg: 'rgba(220,38,38,0.08)',    border: '#DC2626',              text: '#DC2626', opacity: 1    },
    dimmed:    { bg: '#FFFFFF',                 border: 'rgba(150,150,150,0.2)',text: '#9CA3AF', opacity: 0.5  },
  };
  const s = stateStyles[state];

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="
        w-full flex items-center justify-between gap-3
        px-4 py-3.5 rounded-2xl
        press-effect no-tap-highlight
        transition-colors duration-200
      "
      style={{
        backgroundColor: s.bg,
        border:          `2px solid ${s.border}`,
        opacity:         s.opacity,
        cursor:          disabled ? 'default' : 'pointer',
      }}
    >
      <span
        className="font-bold text-sm flex-1 text-start"
        style={{ fontFamily: "'Cairo', sans-serif", color: s.text }}
      >
        {text}
      </span>

      {/* دائرة صح خضراء بجانب الاختيار الصحيح */}
      {state === 'correct' && (
        <div
          className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: '#2D6A3F' }}
        >
          <i className="fi fi-rr-check" aria-hidden="true" style={{ fontSize: '11px', color: '#FFFFFF' }} />
        </div>
      )}

      {/* دائرة خطأ حمراء بجانب اختيار المستخدم الغلط */}
      {state === 'incorrect' && (
        <div
          className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: '#DC2626' }}
        >
          <i className="fi fi-rr-cross" aria-hidden="true" style={{ fontSize: '11px', color: '#FFFFFF' }} />
        </div>
      )}
    </button>
  );
}


function QuizPage() {
  const { t } = useTranslation();

  /*
   * نجلب من Context:
   * pageData     = { levelId, stageId } المُمررة من QuizGroupPage
   * userProfile  = لعرض شخصية المستخدم في شاشة النتيجة
   * navigateTo   = للانتقال لصفحة اختيار المرحلة أو المرحلة التالية
   * goBack       = للرجوع الفعلي بعد تأكيد الخروج
   * levelsData   = بيانات المستويات/المراحل (ديناميكية الآن)
   * completeStage= إنهاء المرحلة + فتح التالية + تحديث النقاط
   */
  const { pageData, userProfile, navigateTo, goBack, levelsData, completeStage, session } = useApp();

  /* احتياطياً: لو دخل حد الصفحة من غير pageData صحيحة، نفترض المرحلة الأولى */
  const levelId = pageData?.levelId ?? 1;
  const stageId = pageData?.stageId ?? 1;

  /* نجد بيانات المستوى والمرحلة (نفس أسلوب البحث في QuizGroupPage) */
  const currentLevel = levelsData.find(l => l.id === levelId) || levelsData[0];
  const currentStage = currentLevel.stages.find(s => s.id === stageId) || currentLevel.stages[0];

  /* --------------------------------------------------
   * حالة الأسئلة - تُحمَّل من Supabase
   * -------------------------------------------------- */
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  /* --------------------------------------------------
   * حالة الاختبار (Local State)
   * currentQuestionIndex → رقم السؤال الحالي (0 = الأول)
   * selectedIndex        → رقم الاختيار الذي ضغط عليه المستخدم
   *                         (null = لسه ما جاوبش على السؤال الحالي)
   * correctCount          → عدد الإجابات الصحيحة حتى الآن
   * isFinished            → true بعد آخر سؤال (تظهر شاشة النتيجة)
   * showExitConfirm        → true لإظهار نافذة "متأكد إنك عايز تخرج؟"
   * -------------------------------------------------- */
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedIndex,        setSelectedIndex]        = useState(null);
  /* نتيجة التصحيح من السيرفر: { isCorrect, correctIndex, explanation } */
  const [answerResult,         setAnswerResult]         = useState(null);
  const [answerError,          setAnswerError]          = useState(null);
  const [retryError,           setRetryError]           = useState(null);
  const [isSubmitting,         setIsSubmitting]         = useState(false);
  const [correctCount,         setCorrectCount]         = useState(0);
  const [isFinished,           setIsFinished]           = useState(false);
  const [showExitConfirm,      setShowExitConfirm]      = useState(false);
  /* نتيجة completeStage بعد إنهاء الاختبار: تحمل معلومة "أين المرحلة
   * التالية بالضبط؟" حتى تقدر شاشة النتيجة تعرض زر ينقل إليها مباشرة */
  const [completionResult,     setCompletionResult]     = useState(null);
  
  /* --------------------------------------------------
   * Timer & Heartbeat State - لإلغاء التايمرات عند الخروج
   * -------------------------------------------------- */
  const [timer, setTimer] = useState(null);
  const [heartbeatInterval, setHeartbeatInterval] = useState(null);
  const [isHeartbeatSkipped, setIsHeartbeatSkipped] = useState(false);

  /* تحميل الأسئلة من قاعدة البيانات عند تغيير المرحلة (levelId أو stageId) */
  useEffect(() => {
    /*
     * 🔑 الإصلاح الأساسي لمشكلة "زر المرحلة التالية ما بيشتغلش":
     * QuizPage نفس المكوّن (نفس الـ instance) يفضل شغّال لما تنتقل
     * من مرحلة لمرحلة تانية عن طريق زرار "المرحلة التالية" (بعكس
     * الرجوع لقائمة المراحل، اللي بيعمل unmount/remount كامل
     * للصفحة فيصفّرها تلقائياً). فلو ما صفّرناش isFinished/
     * currentQuestionIndex/completionResult... يدوياً هنا، هتفضل
     * شاشة نتيجة المرحلة "القديمة" ظاهرة فوق أسئلة المرحلة الجديدة
     * اللي اتحمّلت فعلاً في الخلفية — يعني عملياً الزرار "مش بيعمل
     * حاجة" من منظور المستخدم رغم إن التنقّل حصل فعلياً.
     */
    setCurrentQuestionIndex(0);
    setSelectedIndex(null); setAnswerResult(null); setAnswerError(null);
    setCorrectCount(0);
    setIsFinished(false);
    setCompletionResult(null);
    setShowExitConfirm(false);
    
    // إلغاء أي تايمرات موجودة عند تغيير المرحلة
    if (timer) {
      clearTimeout(timer);
      setTimer(null);
    }
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      setHeartbeatInterval(null);
    }
    setIsHeartbeatSkipped(false);

    async function loadQuestions() {
      setLoading(true);
      setError(null);

      try {
        console.log(`🔄 تحميل أسئلة المستوى ${levelId} / المرحلة ${stageId}...`);

        // 🔑 المرحلة بتتحدد بـ level_id + stage_id مع بعض: stage_id لوحدها بتتكرر 1-10 عبر المستويات
        // محاولة جديدة لو السابقة اتقفلت؛ لازم قبل جلب الأسئلة عشان ترتيب الاختيارات يتطابق
        if (session?.user?.id) {
          const { error: startError } = await supabase.rpc('start_stage_attempt', {
            p_level_id: Number(levelId),
            p_stage_id: Number(stageId),
          });
          if (startError) {
            console.error('❌ فشل بدء المحاولة:', startError);
            setError(serverErrorText(startError) || startError.message);
            setQuestions([]);
            return;
          }
        }

        const { data, error: fetchError } = await supabase.rpc('get_stage_questions', {
          p_level_id: Number(levelId),
          p_stage_id: Number(stageId),
          p_language: getContentLanguage(),
        });

        if (fetchError) {
          console.error('❌ خطأ في تحميل الأسئلة:', fetchError);
          setError(fetchError.message);
          setQuestions([]);
          return;
        }

        if (!data || data.length === 0) {
          console.warn(`⚠️ لا توجد أسئلة للمرحلة ${levelId}-${stageId} في قاعدة البيانات.`);
          setQuestions([]);
          return;
        }

        // الاختيارات متخلطة على السيرفر، والإجابة الصح ما بتوصلش للمتصفح
        const formattedQuestions = shuffleArray(
          data.map((q) => ({
            id: q.id,
            question: q.question,
            options: q.options || [],
            explanation: '',
          }))
        );

        console.log(`✅ تم تحميل ${formattedQuestions.length} سؤال للمرحلة ${levelId}-${stageId}`);
        setQuestions(formattedQuestions);
        
        // ✅ Skip heartbeat مؤقتاً بعد تحميل الأسئلة
        setIsHeartbeatSkipped(true);
        
        // إلغاء التايمر القديم لو موجود
        if (timer) {
          clearTimeout(timer);
          setTimer(null);
        }
        
        // إعادة تشغيل الـ heartbeat بعد 5 ثواني
        const newTimer = setTimeout(() => {
          setIsHeartbeatSkipped(false);
        }, 5000);
        setTimer(newTimer);

      } catch (err) {
        console.error('❌ خطأ غير متوقع:', err);
        setError(err.message);
        setQuestions([]);
      } finally {
        setLoading(false);
      }
    }

    loadQuestions();
  }, [levelId, stageId]); // 🔑 يُعاد التحميل والتصفير عند تغيير أي منهما

  /*
   * 🔑 إلغاء التايمرات عند unmount للمكون
   */
  useEffect(() => {
    return () => {
      // إلغاء التايمر عند unmount
      if (timer) {
        clearTimeout(timer);
        setTimer(null);
      }
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        setHeartbeatInterval(null);
      }
    };
  }, [timer, heartbeatInterval]);

  /*
   * ===================================================
   * حالة التحميل: جاري تحميل الأسئلة من Supabase
   * ===================================================
   */
  if (loading) {
    return (
      <AppWrapper>
        <Header showBack={true} onBack={goBack} />
        <main
          className="flex-1 flex flex-col items-center justify-center gap-4 px-8 text-center"
          style={{ paddingBottom: '48px' }}
        >
          <div
            className="w-12 h-12 rounded-full border-4 border-t-transparent animate-spin"
            style={{ borderColor: '#C8922A', borderTopColor: 'transparent' }}
          />
          <p
            className="text-sm font-semibold"
            style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}
          >
            {t('quiz.loading')}
          </p>
        </main>
      </AppWrapper>
    );
  }

  /*
   * ===================================================
   * حالة الخطأ: حدث خطأ في جلب الأسئلة
   * ===================================================
   */
  if (error) {
    return (
      <AppWrapper>
        <Header showBack={true} onBack={goBack} />
        <main
          className="flex-1 flex flex-col items-center justify-center gap-3 px-8 text-center"
          style={{ paddingBottom: '48px' }}
        >
          <i className="fi fi-rr-exclamation" aria-hidden="true" style={{ fontSize: '46px', color: '#DC2626' }} />
          <h2 className="font-black text-xl" style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}>
            {t('quiz.loadError')}
          </h2>
          <p className="text-sm leading-relaxed" style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}>
            {error}
          </p>
          <button
            onClick={goBack}
            className="mt-2 px-6 py-3 rounded-2xl font-bold text-white press-effect no-tap-highlight"
            style={{ backgroundColor: '#2D6A3F', fontFamily: "'Cairo', sans-serif" }}
          >
            {t('quiz.backToStages')}
          </button>
        </main>
      </AppWrapper>
    );
  }

  /*
   * ===================================================
   * حالة خاصة: لا توجد أسئلة لهذه المرحلة بعد
   * ===================================================
   * يحدث هذا لو أضفت مرحلة جديدة في levels.js وفتحتها
   * (isUnlocked: true) قبل ما تضيف أسئلتها في قاعدة البيانات.
   * بدل ما تنهار الصفحة، نعرض رسالة واضحة ونرجّعه بأمان.
   */
  if (!questions || questions.length === 0) {
    return (
      <AppWrapper>
        <Header showBack={true} onBack={goBack} />
        <main
          className="flex-1 flex flex-col items-center justify-center gap-3 px-8 text-center"
          style={{ paddingBottom: '48px' }}
        >
          <i className="fi fi-rr-hourglass-start" aria-hidden="true" style={{ fontSize: '46px', color: '#805D1B' }} />
          <h2 className="font-black text-xl" style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}>
            {t('quiz.unavailableTitle')}
          </h2>
          <p className="text-sm leading-relaxed" style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}>
            {t('quiz.unavailableBody', { stage: currentStage?.title })}
          </p>
          <button
            onClick={goBack}
            className="mt-2 px-6 py-3 rounded-2xl font-bold text-white press-effect no-tap-highlight"
            style={{ backgroundColor: '#2D6A3F', fontFamily: "'Cairo', sans-serif" }}
          >
            {t('quiz.backToStages')}
          </button>
        </main>
      </AppWrapper>
    );
  }


  /* --------------------------------------------------
   * قيم مُشتقة (Derived Values) - تُحسب من الحالة الحالية
   * -------------------------------------------------- */
  const totalQuestions  = questions.length || 1;
  const question        = questions[currentQuestionIndex];
  const isAnswered       = selectedIndex !== null;
  const isCorrectAnswer  = answerResult?.isCorrect === true;
  const isLastQuestion   = currentQuestionIndex === totalQuestions - 1;

  /* نقاط المرحلة: نفس معادلة السيرفر (finalize_quiz_stage) عشان العرض يطابق المحفوظ */
  const stagePoints = (correct) =>
    Math.round(((currentLevel.maxPoints || 100) / (currentLevel.totalStages || 1) / totalQuestions) * correct);

  /* نسبة تقدم شريط التقدم: تقفز فوراً عند الإجابة، مش عند الضغط على "التالي" فقط */
  const progressPercentage = Math.round(
    ((currentQuestionIndex + (isAnswered ? 1 : 0)) / totalQuestions) * 100
  );


  /*
   * getOptionState - تحدّد الشكل البصري لكل اختيار
   * @param index {number} - رقم الاختيار في مصفوفة options
   */
  const getOptionState = (index) => {
    if (!isAnswered) return 'default';
    if (answerResult && index === answerResult.correctIndex) return 'correct';
    if (index === selectedIndex) return 'incorrect';
    return 'dimmed';
  };


  /* --------------------------------------------------
   * handleSelectOption - عند ضغط المستخدم على اختيار
   * -------------------------------------------------- */
  const handleSelectOption = async (index) => {
    if (isAnswered || isSubmitting) return; /* منع تغيير الإجابة بعد اختيارها */
    setIsSubmitting(true);
    setAnswerError(null);
    const { data, error: submitError } = await supabase.rpc('submit_quiz_answer', {
      p_level_id: Number(levelId),
      p_stage_id: Number(stageId),
      p_question_id: question.id,
      p_selected_index: index,
      p_language: getContentLanguage(),
    });
    setIsSubmitting(false);
    if (submitError || !data?.[0]) {
      console.error('❌ فشل تصحيح الإجابة:', submitError);
      setAnswerError(serverErrorText(submitError) || submitError?.message || '');
      return;
    }
    const result = data[0];
    setAnswerResult({
      isCorrect: result.is_correct,
      correctIndex: result.correct_index,
      explanation: result.explanation || '',
    });
    setSelectedIndex(index);
    if (result.is_correct) {
      setCorrectCount(prev => prev + 1);
      playSound('correct');
    } else {
      playSound('wrong');
    }
  };


  /* --------------------------------------------------
   * handleNext - الانتقال للسؤال التالي، أو لشاشة النتيجة
   * لو كان هذا آخر سؤال
   * -------------------------------------------------- */
  const handleNext = () => {
    if (isLastQuestion) {
      /*
       * correctCount هنا محدّثة بالفعل وتشمل السؤال الأخير،
       * لأن اختيار الإجابة (handleSelectOption) يحدث في ضغطة
       * منفصلة وسابقة لظهور زر "عرض النتيجة" أصلاً
       *
       * completeStage() تُنجز كل شيء دفعة واحدة: تُسجّل المرحلة
       * كمكتملة، تضيف النقاط (دون احتساب مضاعف عند إعادة المحاولة)،
       * وتفتح المرحلة/المستوى التالي تلقائياً — وتُرجع لنا مكان
       * "التالي" بالضبط لنعرض له زراً مباشراً في شاشة النتيجة.
       */
      const result = completeStage(levelId, stageId, stagePoints(correctCount));
      setCompletionResult(result);
      // إعلان بيني بين المراحل (لحظة توقف طبيعية)، والـ lib بيحترم الفاصل وإعدادات Supabase
      void maybeShowInterstitial();
      setIsFinished(true);
    } else {
      setCurrentQuestionIndex(prev => prev + 1);
      setSelectedIndex(null); setAnswerResult(null); setAnswerError(null);
    }
  };


  /* --------------------------------------------------
   * handleRetry - إعادة الاختبار من السؤال الأول
   * -------------------------------------------------- */
  const handleRetry = async () => {
    setRetryError(null);
    /*
     * المرحلة اتقفلت على السيرفر (finalized) بعد أول محاولة. لازم نفتح محاولة جديدة
     * قبل ما نعيد الأسئلة، عشان finalize_quiz_stage تقدر تحفظ النتيجة (best score)
     * بدل ما ترجع ATTEMPT_CLOSED ومانعرفش.
     */
    if (session?.user?.id) {
      const { error: startError } = await supabase.rpc('start_stage_attempt', {
        p_level_id: Number(levelId),
        p_stage_id: Number(stageId),
      });
      if (startError) {
        console.error('❌ فشل بدء المحاولة الجديدة:', startError);
        setRetryError(serverErrorText(startError) || startError.message);
        return;
      }
    }
    setCurrentQuestionIndex(0);
    setSelectedIndex(null); setAnswerResult(null); setAnswerError(null);
    setCorrectCount(0);
    setIsFinished(false);
    setCompletionResult(null);
  };

  /* العودة لقائمة مراحل نفس المستوى */
  const handleBackToStages = () => {
    navigateTo('quiz-group', { levelId });
  };

  /*
   * handleGoToNext - الانتقال مباشرة للمرحلة (أو المستوى) التالي
   * دون المرور بقائمة المراحل، وهذا بالضبط الانتقال "من اختبار
   * لاختبار" و"من مرحلة لمرحلة" الذي كان مفقوداً سابقاً.
   */
  const handleGoToNext = () => {
    if (completionResult?.nextStage) {
      navigateTo('quiz', completionResult.nextStage);
    }
  };

  /*
   * handleBackPress - ضغطة زر "رجوع" في الهيدر
   * أثناء الأسئلة: نعرض تأكيد الخروج (منعاً لفقدان التقدم بالخطأ)
   * في شاشة النتيجة: لا يوجد تقدم لنخسره، فنرجع مباشرة
   */
  const handleBackPress = () => {
    if (isFinished) {
      goBack();
    } else {
      // 🔑 إلغاء التايمر قبل عرض تأكيد الخروج
      if (timer) {
        clearTimeout(timer);
        setTimer(null);
      }
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        setHeartbeatInterval(null);
      }
      setShowExitConfirm(true);
    }
  };

  const confirmExit = () => {
    // 🔑 إلغاء كل التايمرات قبل الخروج نهائياً
    if (timer) {
      clearTimeout(timer);
      setTimer(null);
    }
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      setHeartbeatInterval(null);
    }
    setShowExitConfirm(false);
    goBack();
  };


  /* --------------------------------------------------
   * رسالة شاشة النتيجة - تختلف حسب نسبة الإجابات الصحيحة
   * -------------------------------------------------- */
  const scorePercentage = Math.round((correctCount / totalQuestions) * 100);
  const justFinishedEverything = completionResult?.isLastStageOverall && completionResult?.wasFirstCompletion;
  const resultMessage =
    justFinishedEverything  ? t('quiz.result.legend') :
    scorePercentage === 100 ? t('quiz.result.perfect') :
    scorePercentage >= 70   ? t('quiz.result.great') :
    scorePercentage >= 40   ? t('quiz.result.good') :
                               t('quiz.result.retry');

  /* هل المرحلة التالية تقع في مستوى جديد كلياً؟ (يستحق تسمية مختلفة للزر) */
  const nextIsNewLevel = completionResult?.nextStage && completionResult.nextStage.levelId !== levelId;

  const finalPoints = stagePoints(correctCount);


  return (
    <AppWrapper fullHeight>
      <Header showBack={true} onBack={handleBackPress} />

      {isFinished ? (

        /* =====================================================
         * شاشة النتيجة النهائية
         * ===================================================== */
        <main
          className="flex-1 min-h-0 overflow-y-auto app-scroll flex flex-col items-center justify-center px-6"
          style={{ paddingBottom: '32px' }}
        >
          <div className="w-full flex flex-col items-center animate-fade-in-up">

            {/* نجوم زخرفية */}
            <div className="flex items-center gap-2 mb-3">
              <span style={{ color: '#C8922A', fontSize: '9px' }}>✦</span>
              <span style={{ color: '#C8922A', fontSize: '15px' }}>✦</span>
              <span style={{ color: '#C8922A', fontSize: '9px' }}>✦</span>
            </div>

            <ExplorerCharacter size={100} gender={userProfile.character} />

            <h2
              className="font-black text-xl mt-3 text-center px-4"
              style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}
            >
              {resultMessage}
            </h2>
            <p
              className="text-sm mt-1 text-center"
              style={{ fontFamily: "'Cairo', sans-serif", color: '#8B4513' }}
            >
              {t('quiz.stageComplete', { stage: currentStage?.title })}
            </p>

            {/* دائرة الدرجة */}
            <div
              className="mt-6 mb-4 w-32 h-32 rounded-full flex flex-col items-center justify-center"
              style={{
                backgroundColor: currentLevel.bgColor,
                border:          `4px solid ${currentLevel.badgeText}`,
              }}
            >
              <span
                className="font-black text-3xl text-white"
                style={{ fontFamily: "'Cairo', sans-serif" }}
              >
                {correctCount}/{totalQuestions}
              </span>
              <span
                className="text-xs font-semibold mt-0.5"
                style={{ fontFamily: "'Cairo', sans-serif", color: currentLevel.badgeText }}
              >
                {t('quiz.correctAnswer')}
              </span>
            </div>

            {/* النقاط المكتسبة */}
            <div
              className="flex items-center gap-2 px-5 py-2.5 rounded-full mb-8"
              style={{ backgroundColor: '#FDF3E3', border: '1px solid rgba(200,146,42,0.3)' }}
            >
              <i className="fi fi-rr-star" aria-hidden="true" style={{ fontSize: '15px', color: '#805D1B' }} />
              <span
                className="font-bold text-sm"
                style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}
              >
                {t('quiz.points', { count: finalPoints })}
              </span>
            </div>

            {/* زر الانتقال المباشر للمرحلة أو المستوى التالي (عند توفره) */}
            {completionResult?.nextStage && (
              <button
                onClick={handleGoToNext}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-white press-effect no-tap-highlight mb-3"
                style={{ backgroundColor: '#C8922A', fontFamily: "'Cairo', sans-serif" }}
              >
                <span>{nextIsNewLevel ? t('quiz.nextLevel') : t('quiz.nextStage')}</span>
                <i className="fi fi-rr-arrow-small-right" aria-hidden="true" style={{ fontSize: '14px' }} />
              </button>
            )}

            {/* <RewardedAdButton /> معلّق مؤقتاً: الإعلان المكافئ غير مستخدم حالياً */}

            {justFinishedEverything && (
              <p
                className="text-xs text-center mb-3 px-4"
                style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}
              >
                {t('quiz.allCompleted')}
              </p>
            )}

            {retryError && (
              <p role="alert" className="text-sm font-bold mb-3 text-center" style={{ color: '#DC2626' }}>{retryError}</p>
            )}

            {/* أزرار الإجراءات */}
            <div className="w-full flex gap-3">
              <button
                onClick={handleRetry}
                className="flex-1 py-3.5 rounded-2xl font-bold press-effect no-tap-highlight"
                style={{ backgroundColor: '#F3F4F6', color: '#6B7280', fontFamily: "'Cairo', sans-serif" }}
              >
                {t('common.retry')}
              </button>
              <button
                onClick={handleBackToStages}
                className="flex-1 py-3.5 rounded-2xl font-bold text-white press-effect no-tap-highlight"
                style={{ backgroundColor: '#2D6A3F', fontFamily: "'Cairo', sans-serif" }}
              >
                {t('quiz.backToStagesShort')}
              </button>
            </div>
          </div>
        </main>

      ) : (

        /* =====================================================
         * شاشة السؤال الحالي
         * ===================================================== */
        <>
        <main
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden app-scroll"
          style={{ paddingBottom: '32px' }}
        >

          {/* ===== شارة المستوى + اسم المرحلة ===== */}
          <div className="px-4 pt-1 flex items-center justify-center gap-2 mb-3">
            <div
              className="px-3 py-1 rounded-full"
              style={{ backgroundColor: currentLevel.headerBg }}
            >
              <span
                className="font-bold text-white"
                style={{ fontFamily: "'Cinzel', serif", fontSize: '11px' }}
              >
                {currentLevel.nameEn}
              </span>
            </div>
            <span
              className="font-bold text-sm"
              style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}
            >
              {currentStage?.emoji} {currentStage?.title}
            </span>
          </div>

          {/* ===== عداد الأسئلة + شريط التقدم ===== */}
          <div className="px-4 mb-4">
            <div className="flex items-center justify-between mb-1.5">
              <span
                className="text-xs font-bold"
                style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}
              >
                {t('quiz.progress', { current: currentQuestionIndex + 1, total: totalQuestions })}
              </span>
              <span
                className="text-xs font-bold"
                style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}
              >
                {t('quiz.correctCount', { count: correctCount })}
              </span>
            </div>
            <div
              dir="ltr"
              className="w-full h-2.5 rounded-full overflow-hidden"
              style={{ backgroundColor: 'rgba(61,43,31,0.15)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progressPercentage}%`, backgroundColor: currentLevel.bgColor }}
              />
            </div>
          </div>


          {/* ===== بطاقة السؤال + الاختيارات (key تُعيد تشغيل الأنيميشن مع كل سؤال جديد) ===== */}
          <div key={question.id} className="animate-fade-in-up">

            <div className="px-4 mb-4">
              <div
                className="rounded-2xl p-5"
                style={{
                  backgroundColor: 'white',
                  border:          '1px solid rgba(200,146,42,0.2)',
                  boxShadow:       '0 4px 15px rgba(61,43,31,0.08)',
                }}
              >
                <p
                  className="font-black text-lg leading-relaxed text-center"
                  style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}
                >
                  {question.question}
                </p>
              </div>
            </div>

            <div className="px-4 space-y-3">
              {question.options.map((option, index) => (
                <AnswerOption
                  key={index}
                  text={option}
                  state={getOptionState(index)}
                  disabled={isAnswered}
                  onClick={() => handleSelectOption(index)}
                />
              ))}
            </div>
          </div>


          {/* ===== شريط التغذية الراجعة + زر المتابعة (يظهران فقط بعد الإجابة) ===== */}
          {isAnswered && (
            <div className="px-4 mt-4 animate-fade-in-up">

              <div
                className="rounded-2xl p-4 mb-4"
                style={{
                  backgroundColor: isCorrectAnswer ? 'rgba(45,106,63,0.08)' : 'rgba(220,38,38,0.06)',
                  border:          `1.5px solid ${isCorrectAnswer ? 'rgba(45,106,63,0.3)' : 'rgba(220,38,38,0.3)'}`,
                }}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <i
                    className={isCorrectAnswer ? 'fi fi-rr-check-circle' : 'fi fi-rr-cross-circle'}
                    aria-hidden="true"
                    style={{ fontSize: '17px', color: isCorrectAnswer ? '#2D6A3F' : '#DC2626' }}
                  />
                  <span
                    className="font-black text-sm"
                    style={{ fontFamily: "'Cairo', sans-serif", color: isCorrectAnswer ? '#2D6A3F' : '#DC2626' }}
                  >
                    {isCorrectAnswer
                      ? t('quiz.correctExclaim')
                      : t('quiz.wrongAnswer', { answer: question.options[answerResult?.correctIndex] })}
                  </span>
                </div>
                {answerError && (
                  <p className="text-sm font-bold mt-2" style={{ color: '#DC2626' }}>{answerError}</p>
                )}
                {answerResult?.explanation && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}
                  >
                    {answerResult.explanation}
                  </p>
                )}
              </div>

            </div>
          )}

        </main>

        {isAnswered && (
          <div
            className="flex-shrink-0 px-4 pt-2"
            style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
          >
                  <button
                    onClick={handleNext}
                    className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-white press-effect no-tap-highlight"
                    style={{ backgroundColor: '#2D6A3F', fontFamily: "'Cairo', sans-serif" }}
                  >
                    {isLastQuestion ? t('quiz.showResult') : t('quiz.nextQuestion')}
                    <i className="fi fi-rr-arrow-small-right" aria-hidden="true" style={{ fontSize: '13px', color: '#FFFFFF' }} />
                  </button>
          </div>
        )}
        </>
      )}


      {/* ===== نافذة تأكيد الخروج (تظهر فقط أثناء الأسئلة، وليس في شاشة النتيجة) ===== */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{
            backgroundColor: 'rgba(0,0,0,0.5)',
            width: '100%',
            maxWidth: '448px',
            left: '50%',
            right: 'auto',
            transform: 'translateX(-50%)',
            padding: '0 24px',
            boxSizing: 'border-box',
          }}
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="w-full rounded-3xl p-6"
            style={{ backgroundColor: 'white' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              className="font-bold text-lg mb-2 text-center"
              style={{ fontFamily: "'Cairo', sans-serif", color: '#3D2B1F' }}
            >
              {t('quiz.exitTitle')}
            </h3>
            <p
              className="text-sm text-center mb-4"
              style={{ fontFamily: "'Cairo', sans-serif", color: '#8B5A2B' }}
            >
              {t('quiz.exitBody')}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-3 rounded-xl font-bold text-white"
                style={{ fontFamily: "'Cairo', sans-serif", backgroundColor: '#2D6A3F' }}
              >
                {t('quiz.continueQuiz')}
              </button>
              <button
                onClick={confirmExit}
                className="flex-1 py-3 rounded-xl font-bold"
                style={{ fontFamily: "'Cairo', sans-serif", backgroundColor: '#F3F4F6', color: '#6B7280' }}
              >
                {t('quiz.exit')}
              </button>
            </div>
          </div>
        </div>
      )}

    </AppWrapper>
  );
}

export default QuizPage;