# Quiniela AI Council

تطبيق ويب تقدمي (PWA) لتحليل مباريات Quiniela الإسبانية، بواجهة عربية، وجلب الجولة أو استخراج المباريات من صورة.

## مجلس النماذج عبر OpenRouter

1. OpenAI GPT-6.3 Astra — بحث ويب عبر أداة OpenRouter Web Search.
2. Anthropic Claude Opus 5.5.
3. xAI Grok 4.7.
4. Google Gemini 3.8 Flash.
5. Meta Muse Spark 1.3.

جميع النماذج تستخدم مفتاح OpenRouter واحداً عبر واجهة Chat Completions المتوافقة مع OpenAI. معرّفات النماذج مثبتة صراحةً لتجنب تبدلها تلقائياً.

## متغيرات البيئة

- `OPENROUTER_API_KEY`: مفتاح OpenRouter (سري، في Render فقط).
- `MODEL_IMAGE_READER`: اختياري؛ الافتراضي `google/gemini-3.8-flash` لاستخراج المباريات من الصور.

لا تضع المفاتيح في ملفات الواجهة أو GitHub. لا يلزم مفتاح منفصل من OpenAI أو Anthropic أو xAI أو Google أو Meta عند استخدام OpenRouter.

## نقاط مهمة حول التكلفة

النماذج مدفوعة حسب التوكنات، كما أن البحث المباشر قد يضيف رسوماً. يحد التطبيق من طول المخرجات، لكن الحد المالي الصارم يجب ضبطه أيضاً من لوحة OpenRouter نفسها؛ لا تعتمد على حد داخل ذاكرة خادم Render وحده لأنه قد يعاد تشغيله.

الأسعار تختلف حسب النموذج والمزود وقد تتغير؛ راجع صفحة كل نموذج في OpenRouter قبل الاستخدام المكثف. رفع حد الحساب أو حد الإنفاق لا يعني أن التطبيق يحتاج إلى إنفاقه.

## التشغيل

Node.js 20+:
`npm install` ثم `npm start`.

## Render

اضبط `OPENROUTER_API_KEY` في Environment Variables. افحص `/api/health` لمعرفة حالة الإعداد، و`/api/providers/test` لاختبار النماذج الخمسة بطلب قصير لكل نموذج.

التحليل احتمالي ولا يضمن نتائج المراهنات. راجع المصادر والتشكيلات والغيابات قبل اتخاذ أي قرار.


## Experimental probability aggregation (branch: experiment/probability-engine)

This branch changes the council aggregation from a simple arithmetic mean to a normalized median ensemble. Each model's 1/X/2 values are normalized before aggregation, so harmless rounding does not invalidate a report. The interface displays the strongest median outcome, the gap to the second outcome, and average model disagreement.

The signal is deliberately conservative: fewer than three valid model reports, a weak leading probability, a narrow gap, or high disagreement marks the match as unsuitable for a confident single pick. This is a decision-support heuristic, not a calibrated probability model and not a promise of profit.

Important limitations before production use:
- The current analysis still depends on the models' own research and may contain incomplete or stale information.
- No verified historical match database, xG feed, bookmaker-odds feed, Elo ratings, or backtest is connected yet.
- Do not interpret the displayed confidence labels as statistically calibrated until a walk-forward backtest has been run on past Quiniela rounds without data leakage.
- Keep the production `main` branch unchanged until syntax checks, API tests, and historical validation pass.
