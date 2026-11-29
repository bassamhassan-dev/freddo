# نشر فريدو على Railway — مجاني فعلاً (خطوات بالمصري)

الدليل ده خاص بـ Railway. الخطوات المشتركة (Atlas، Brevo، المنيو، الأدمن، جوجل) موجودة بالتفصيل في `docs/DEPLOY-FREE-AR.md` — هنا بنعيد اللي بيتغيّر بس.

## الحقائق من توثيق Railway الرسمي (اتأكدت منها ٢٩ نوفمبر ٢٠٢٦)

| البند | Free plan | Trial (أول ٣٠ يوم) | Hobby |
|---|---|---|---|
| السعر | **٠ دولار** | ٠ دولار | ٥ دولار/شهر |
| كارت بنكي | **مش مطلوب** | مش مطلوب | **مطلوب** (من ٣٠ مارس ٢٠٢٦) |
| رصيد استخدام | **١ دولار كل شهر** (مايتنقلش للشهر اللي بعده) | **٥ دولار مرة واحدة** | ٥ دولار مشمولة |
| النوم | **بينام بعد ٥–١٠ دقايق** بدون حركة صادرة، وبيصحى في ثواني | **ماينامش خالص** | ماينامش |
| الموارد | مشروع واحد، ٣ خدمات، كل خدمة ١ vCPU / 0.5GB RAM | ٢ vCPU / 1GB | ٤٨ vCPU |
| دومين | `*.up.railway.app` مجاني | + دومين مخصص | + دومين مخصص |
| WebSocket | مدعوم | مدعوم | مدعوم |

**نقطة مهمة في النوم:** Railway بيقول إن النوم بيتحدد بـ**الحركة الصادرة** مش بالزيارات الجاية. يعني:
- زائر بيدخل ويقفل → الخدمة بتنام بعد ٥–١٠ دقايق.
- **تاب أدمن مفتوح عنده WebSocket شغال = الخدمة مابتقعدش تنام** (الـsocket بيبعت ping/pong). وده بيستهلك من الدولار.
- ping من مونيتور **مش** هيمنع النوم في Railway (بخلاف Render). فمفيش حاجة اسمها keep-alive هنا.

**الدولار بيكفي قد إيه؟** الأسعار: ٥٠ دولار/جيجا رام/شهر. يعني:
- ١٠٠ ميجا رام شغالة ٢٤ ساعة = ١ دولار بالظبط.
- ١٥٠ ميجا شغالة ٢٤ ساعة = ~١.٥ دولار → **الخدمة بتقف** لما الدولار يخلص لحد الشهر اللي بعده (البيانات بتفضل مكانها).
- كل ما تنام أكتر، كل ما الدولار يكفي أكتر. الاستخدام الطبيعي (الموقع بينام بين الزوار) بيكفي.

**الخلاصة بصراحة:** Railway **ممكن يكون مجاني فعلاً** (Free plan، بدون كارت)، بشرط:
1. تقبل إن الخدمة تنام وتصحى في ثواني (أسرع من Render).
2. متسيبش تاب الأدمن مفتوح ٢٤ ساعة (ده اللي بيشرب الدولار).
3. أول ٣٠ يوم هتكون مرتاحة (Trial بدون نوم). بعدهم إما Free بنوم، أو Hobby بـ٥ دولار (ساعتها الكارت مطلوب).

---

## القطعة ١ — الحساب والمشروع (١٠ دقايق)

1. https://railway.com → **Login with GitHub**.
2. **New Project** → **Deploy from GitHub repo** → اختار ريبو `freddo` (لو مش ظاهر: **Configure GitHub App** واسمح للريبو).
3. Railway هيبدأ بيلد أول واحد ويفشل غالبًا — عادي، لسه بنظبط الإعدادات.
4. **مهم:** من إعدادات الخدمة، **Root Directory** يفضل فاضي (جذر الريبو)، لأن البيلد بيبني الواجهة والسيرفر من نفس المكان.
5. **Settings → Source**: اتأكد إن الـBranch = `main` وإن **Auto Deploy** مفعّل (كل push بينزل لوحده).

## القطعة ٢ — أوامر البيلد والتشغيل (٥ دقايق)

الكود بقى فيه `npm start` في الجذر بيشغّل السيرفر، و`npm run build` بيبني الواجهة. فمعظم الحالات هتشتغل تلقائي، بس اضبطها بنفسك عشان تبقى مضمونة:

1. **Settings → Build**:
   - **Build Command**: `npm install && npm run build`
2. **Settings → Deploy**:
   - **Custom Start Command**: `npm start`
   - **Healthcheck Path**: `/api/health`
   - **Healthcheck Timeout**: 300 (الافتراضي كفاية)
3. **مش محتاج تحدد PORT**: Railway بيحقن `PORT` والسيرفر بيقراه (`process.env.PORT`)، وبيسمع على كل الواجهات. لو الخدمة اشتغلت واللينك بيدي 502، يبقى البورت هو المشكلة الوحيدة المحتملة — ساعتها **Settings → Networking → Target Port** = نفس الرقم اللي ظهر في اللوج (`Freddo API listening on http://localhost:XXXX`).

## القطعة ٣ — المتغيرات (١٠ دقايق)

**Variables → Raw Editor** والصق القائمة دي بعد ما تعوّض القيم (مفيش سر واحد بيتبعت في الشات):

```
NODE_ENV=production
PORT=5000
MONGO_URI=mongodb+srv://...
CLIENT_URL=https://<الدومين اللي هيطلعلك في القطعة ٤>
JWT_ACCESS_SECRET=...
JWT_REFRESH_SECRET=...
BREVO_API_KEY=...
MAIL_FROM="Freddo Cafe <الإيميل المتحقق في Brevo>"
ADMIN_NOTIFY_EMAIL=...
REQUIRE_EMAIL_VERIFICATION=false
```

- **الإيميل على Railway لازم يتبعت من **Brevo API** مش SMTP**: Railway قافل بورتات SMTP الصادرة (25/465/587) على كل الخطط (Free/Trial/Hobby)، فأي محاولة SMTP بتفضل مستنية لحد ما تـtimeout (كانت بتوقف التسجيل ١٠٠ ثانية). حط `BREVO_API_KEY` (Brevo → SMTP & API → API keys) وسيب `SMTP_HOST` و `SMTP_USER` و `SMTP_PASS` فاضيين. المتغيرات القديمة دي بتتجاهل خالص لما المفتاح موجود.
- **`MAIL_FROM` لازم يكون الإيميل/الدومين المتحقق في Brevo**، وإلا Brevo بيرفض الإرسال (401/400 في اللوج).
- **`REQUIRE_EMAIL_VERIFICATION=false`** (اختياري، للديمو): بيخلي العميل الجديد متأكد تلقائيًا من غير إيميل تأكيد، ويقدر يطلب على طول. الافتراضي `true` — سيبها فاضية أو `true` في البيع الحقيقي.
- الإيميل كله بيتبعت في الخلفية: التسجيل والطلب بيرجعوا فورًا حتى لو Brevo وقع.

اختياري: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

- **`NODE_ENV=production` إجباري**: عليه بيتوقف `trust proxy` (redirect جوجل https + كوكي `Secure`) وخدمة الواجهة المبنية من نفس السيرفر.
- **`PORT=5000`**: تقدر تسيبه فاضي، بس لو حطيته لازم يطابق Target Port في Networking.
- **`CLIENT_URL` لازم يكون نفس دومين Railway بالحرف** (https، من غير `/` في الآخر) — ده اللي بيظبط CORS و redirect اللوجين.

## القطعة ٤ — الدومين وأول تشغيل (٥ دقايق)

1. **Settings → Networking** → **Generate Domain** → هيطلعلك حاجة زي:
   `https://freddo-production-a1b2.up.railway.app`
2. انسخه، وارجع لـ**Variables** وحطّه في `CLIENT_URL` بنفس الحرف، وبعدها **Deploy → Redeploy**.
3. افتح `https://<الدومين>/api/health` → لازم `"status":"ok"` و`"db":"ok"`.
4. افتح `https://<الدومين>/` → الموقع.
5. من **Deploy Logs** اتأكد من السطور:
   ```
   [config] email: ON via Brevo API (HTTPS)
   [config] email verification: ON / OFF (REQUIRE_EMAIL_VERIFICATION=false) - accounts are verified at sign-up
   [config] push notifications: ON / OFF, missing ...
   [config] admin email: ON (1 address) / OFF, ADMIN_NOTIFY_EMAIL missing
   MongoDB connected: freddo
   ```

## القطعة ٥ — جوجل والإشعارات (١٠ دقايق)

- **Google Console** → OAuth client → **Authorized JavaScript origins**: `https://<الدومين>`
  **Authorized redirect URIs**: `https://<الدومين>/api/auth/oauth/google/callback`
  (أو انسخ `redirectUri` من `https://<الدومين>/api/auth/oauth/status` حرفيًا.)
  بعد الحفظ: حدّث المتغيرات → Redeploy.
- **إشعارات الموبايل**: `npm run vapid-keys -w server` على جهازك → حط المفتاحين + `VAPID_SUBJECT=mailto:ايميلك` → Redeploy → من الموبايل: الجرس → **شغّل إشعارات الموبايل**.
  تذكير: الإشعار بيتبعت من السيرفر، فلو الخدمة نايمة الإشعار مش هيوصل لحد ما تصحى.

## القطعة ٦ — الداتابيز والإيميل والمنيو (من الدليل التاني)

اتبع في `docs/DEPLOY-FREE-AR.md`:
- **الخطوة ١**: Atlas M0 → `MONGO_URI`.
- **الخطوة ٢**: `npm run import-menu -w server -- --apply` ثم `npm run import-content -w server -- --dry-run` (يقولك الناقص) و`npm run import-content -w server` (ترابيزات + ماركي + سوشيال + بانرات + كوبون WELCOME10، إدخال بس) ثم `npm run create-admin -w server` **من جهازك** (Railway Free مالوش shell في المتصفح؛ ولو حبيت تستخدم Railway CLI: `railway run npm run create-admin` بيشغّل الأمر محليًا بمتغيرات الخدمة).
- **الخطوة ٣**: Brevo + بريد متحقق + `ADMIN_NOTIFY_EMAIL`.

## الفروق عن دليل Render (لو هتختار)

| البند | Render Free | Railway Free |
|---|---|---|
| كارت | لأ | لأ |
| الرصيد | ٧٥٠ ساعة/شهر | ١ دولار استخدام/شهر |
| النوم | بعد ١٥ دقيقة بدون زيارات، صحوة ~دقيقة | بعد ٥–١٠ دقايق بدون حركة صادرة، صحوة ثواني |
| keep-alive بمونيتور | بينفع | **مابينفعش** (النوم بالحركة الصادرة) |
| لو الرصيد خلص | خدماتك بتتوقف لباقي الشهر | خدماتك بتتوقف لباقي الشهر (البيانات بتفضل) |
| أول ٣٠ يوم | نفس القيود | **بدون نوم** (Trial) |

## أعطال شائعة على Railway

| العرض | السبب | الحل |
|---|---|---|
| 502 أو "Application failed to respond" | السيرفر مش سامع على `PORT` | سيب `PORT` من المتغيرات أو ظبط Target Port على نفس الرقم |
| البيلد فشل | مفيش `npm install` أو الـRoot غلط | Build Command = `npm install && npm run build`، Root فاضي |
| الدخول بيقع بعد قفل الصفحة | `CLIENT_URL` مش مطابق للدومين | نفس الدومين بالحرف ثم Redeploy |
| الصفحة بتفتح لكن `/api/...` 502 | نفس مشكلة البورت | فوق |
| الخدمة بتقف في نص الشهر | الدولار خلص (تاب أدمن مفتوح ٢٤ ساعة غالبًا) | اقفل التابات، أو Hobby بـ٥ دولار |
| `db":"down"` | IP مش مسموح في Atlas أو الرابط غلط | Network Access: `0.0.0.0/0` |
