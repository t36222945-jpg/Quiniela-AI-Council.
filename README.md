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


## Experimental OmniRoute gateway (branch only)

This integration is optional and is not enabled in the production `main` branch.
Set both `OMNIROUTE_BASE_URL` (including the `/v1` path) and
`OMNIROUTE_API_KEY` on the test deployment to route ordinary model requests
through OmniRoute. Keep `OPENROUTER_API_KEY` configured because the
GPT-based web-search research call deliberately remains on OpenRouter.

Optional `OMNIROUTE_MODEL_MAP` is a JSON object mapping the existing model IDs
to model IDs actually returned by the connected OmniRoute instance, for example:

```json
{
  "anthropic/claude-opus-5.5": "REPLACE_WITH_CONNECTED_CLAUDE_MODEL_ID",
  "meta/muse-spark-1.3": "REPLACE_WITH_CONNECTED_MUSE_MODEL_ID"
}
```

Do not copy browser cookies, session tokens, or provider credentials into this
repository. Add them only through OmniRoute's authenticated dashboard. Do not
enable a provider until its account terms and actual request limits have been
checked. The gateway test deployment requires API-key authentication and
persistent storage; it is separate from the existing Quiniela service.
