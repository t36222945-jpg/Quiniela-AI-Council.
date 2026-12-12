# Quiniela AI Council

تطبيق ويب تقدمي (PWA) لتحليل مباريات Quiniela الإسبانية، مع واجهة عربية ودعم إدخال المباريات تلقائياً أو استخراجها من صورة.

## النماذج والاتصال
- Google Gemini 3.8 Flash عبر Gemini Developer API مباشرة.
- Groq GPT-OSS 120B مع أداة البحث المباشر في الويب.
- Groq Qwen 3.8 27B لمراجعة مستقلة للتوقعات.
- لا يستخدم التطبيق OpenRouter أو Meta API.

## التشغيل
يتطلب Node.js 20 أو أحدث.

1. انسخ .env.example إلى .env.
2. أضف GEMINI_API_KEY من Google AI Studio وGROQ_API_KEY من Groq Console.
3. نفّذ npm install ثم npm start.
4. على Render أضف المفتاحين كمتغيرات بيئة سرية، ولا تضعهما في ملفات الواجهة أو GitHub.

## اختبار الاتصال
- GET /api/health يعرض وجود المفاتيح وإعداد النماذج دون كشف قيمها.
- GET /api/providers/test ينفذ طلباً قصيراً لكل نموذج ويعرض نتيجة الاتصال.

## حدود النسخة المجانية
تعتمد المجانية على حدود Google AI Studio وGroq للحساب؛ قد تتغير الحصص أو تتوقف مؤقتاً عند بلوغ الحد. البحث المباشر يتم عبر أداة Groq Browser Search في GPT-OSS. لا توجد ضمانات لنتائج الرهان، ويجب التحقق من الأخبار والتشكيلات من المصادر الأصلية.

## Android
افتح رابط HTTPS في Chrome ثم اختر Install app / Add to Home screen.
