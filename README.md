# Quiniela AI Council

تطبيق ويب تقدمي (PWA) لتحليل مباريات Quiniela الإسبانية، بواجهة عربية، وجلب الجولة أو استخراج المباريات من صورة.

## مزودات الذكاء الاصطناعي

### Experiential Labs
- اضبط `AI_PROVIDER=experiential`.
- أضف `EXPLABS_API_KEY` في Render Environment Variables فقط.
- عنوان API: `https://api.experientiallabs.ai/v1`.
- النموذجان الافتراضيان: `gpt-6-luna` و`deepseek-v4.1-flash`.
- يمكن تغييرهما عبر `EXPERIENTIAL_MODEL_ANALYST` و`EXPERIENTIAL_MODEL_REVIEWER`.
- المسار `/api/providers/experiential/models` يعرض النماذج التي يسمح بها المفتاح.
- طلبات Experiential ترسل بصيغة OpenAI Chat Completions وبجسم مختصر لتفادي معاملات sampling غير المدعومة.
- البحث المباشر عبر OpenRouter Web Search غير مفعّل في مسار Experiential حالياً.
- استخراج المباريات من الصور ما زال يستخدم `OPENROUTER_API_KEY` ونموذج `MODEL_IMAGE_READER`.

### OpenRouter
- اضبط `AI_PROVIDER=openrouter` لاستخدام مجلس OpenRouter الحالي.
- `OPENROUTER_API_KEY` يبقى سرياً في Render.
- النماذج الحالية: GPT، Claude، Grok، Gemini وMuse وفق المعرّفات الموجودة في `server.js`.

## متغيرات البيئة

راجع `.env.example`. لا تضع أي مفتاح API في GitHub أو ملفات الواجهة.

## الاختبار
- `GET /api/health`: حالة المزود المختار.
- `GET /api/providers/experiential/models`: قائمة النماذج المتاحة للمفتاح.
- `GET /api/providers/test`: اختبار قصير لكل نموذج مضبوط؛ قد يستهلك رصيداً أو يخضع لشروط التحقق.

## ملاحظات التكلفة
الوصول المجاني الأساسي في Experiential يتطلب التحقق من البطاقة، ويشمل GPT-6 Luna وDeepSeek V4.1 Flash وClef ضمن حدود يومية ودقيقة محددة. تأكد من إيقاف خيار الاستمرار على الرصيد المدفوع إذا كنت لا تريد أي إنفاق بعد نفاد الحصة. لا تنفذ اختبارات توليد قبل التحقق من حالة الحساب وحدود الإنفاق.

التحليل احتمالي ولا يضمن نتائج المراهنات. راجع المصادر والتشكيلات والغيابات قبل اتخاذ أي قرار.

## التشغيل
Node.js 20+: `npm install` ثم `npm start`.
