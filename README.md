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


## تجربة تقليل الاستهلاك (فرع تجريبي)

- فرع `experiment/low-token-analysis` يخفض سقف مخرجات كل نموذج إلى 500 token ويختصر JSON إلى الاحتمالات ودرجة الثقة وسبب قصير.
- يمكن إرسال مباراة واحدة إلى `/api/analyze` لاختبارها، أو 15 مباراة للجولة.
- في الواجهة يظهر زر «اختبار هذه المباراة» بجانب كل مباراة.
- هذه التغييرات تجريبية ولم تُنشر إلى Render. حد 500 token يحد المخرجات فقط ولا يلغي تكلفة مدخلات الطلب أو البحث، ولا يضمن أن الرصيد المتاح يكفي.


## OpenRouter credit fallback

- `/api/openrouter/status` returns a limited, non-secret summary of the API key's remaining limit and free-request quota.
- If a paid model returns HTTP 402 / insufficient credits during analysis, the server stops the paid-model sequence and makes one attempt through `openrouter/free`.
- Image extraction also falls back to `openrouter/free` after a paid-model 402.
- The UI labels this as one free fallback model; it does not pretend that the five paid models answered.
- OpenRouter free models have request quotas and availability limits. A negative account balance can block free-model calls too. This fallback does not bypass OpenRouter billing or balance restrictions.
