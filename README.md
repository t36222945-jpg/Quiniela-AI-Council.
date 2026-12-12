# Quiniela AI Council

تطبيق ويب تقدمي (PWA) لتحليل مباريات Quiniela الإسبانية، بواجهة عربية، وجلب الجولة أو استخراج المباريات من صورة.

## مجلس النماذج المجانية

1. OpenAI GPT-OSS 120B عبر Groq — بحث ويب مباشر عبر browser_search.
2. OpenAI GPT-OSS 20B عبر Groq.
3. Qwen 3.8 27B عبر Groq.
4. Gemini 2.5 Flash عبر Gemini Developer API.
5. Z.ai GLM-4.7 Flash عبر Cloudflare Workers AI.

هذه نماذج مفتوحة/مستضافة عبر مزودي الاستدلال، وليست اشتراكات ChatGPT أو Claude أو Grok. المجانية تعني حدود الحصة المجانية لكل مزود، وليست استخداماً غير محدوداً أو ضماناً لاستمرار الحصة.

## مفاتيح البيئة

أضف المتغيرات التالية في Render Environment:

- `GROQ_API_KEY`: مفتاح Groq Free.
- `GEMINI_API_KEY`: مفتاح Google AI Studio إذا كان مشروعك مؤهلاً للحصة المجانية.
- `CLOUDFLARE_API_TOKEN`: رمز API بصلاحية Workers AI.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare Account ID.
- `GEMINI_MODEL`: افتراضياً `gemini-2.5-flash`.

لا تضع المفاتيح في ملفات الواجهة أو GitHub. إذا لم تضف بيانات Cloudflare سيعمل المجلس بأربعة نماذج، وسيظهر النموذج الخامس كغير مهيأ.

## الحدود

- Groq يفرض حدوداً على الطلبات والتوكنات لكل نموذج وحساب.
- Gemini Free tier محدود بالنماذج والحصص، وقد تختلف أهلية الحساب.
- Cloudflare Workers AI يوفر حصة مجانية يومية قدرها 10,000 Neurons؛ بعض النماذج تتطلب خطة مدفوعة، لذلك يستخدم المشروع GLM-4.7-Flash الذي أدرجته Cloudflare ضمن النماذج المتاحة على الخطة المجانية.
- عند تجاوز أي حصة، قد يفشل النموذج مؤقتاً؛ لا يتحول التطبيق تلقائياً إلى مدفوع.

## التشغيل

Node.js 20+:
`npm install` ثم `npm start`.

## Render

أضف متغيرات البيئة السرية أعلاه إلى الخدمة. افحص `/api/health` لمعرفة النماذج المهيأة، و`/api/providers/test` لاختبار الاتصال. افتح رابط HTTPS على Android ثم اختر Install app / Add to Home screen.

التحليل احتمالي ولا يضمن نتائج المراهنات. راجع المصادر والتشكيلات والغيابات قبل اتخاذ أي قرار.
