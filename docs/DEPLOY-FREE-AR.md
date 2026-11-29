# نشر فريدو مجانًا ١٠٠٪ (خطوة بخطوة، من غير دومين ومن غير فلوس)

الهدف: الموقع يشتغل على لينك حقيقي، بكودك من GitHub، بتكلفة صفر.

## القرار الأول: خدمة واحدة بتخدم الموقع والـAPI مع بعض

الكود بقى بيعرف يخدم الواجهة المبنية والـAPI من **نفس الأصل (origin)**. ده مش ترف: كوكي تجديد الدخول `SameSite=Lax` مش بيتبعت بين دومينين مختلفين، فلينك زي `freddo.vercel.app` مع API على `freddo.onrender.com` معناه إن الدخول يقع بعد ما الصفحة تتقفل. خدمة واحدة = أصل واحد = مفيش CORS ولا مشكلة كوكيز.

**الحصيلة:** لينك واحد زي `https://freddo.onrender.com`، منه بتفتح الموقع ومنه بيشتغل الـAPI والـWebSocket والإشعارات.

## الحقائق اللي بنى عليها الاختيار (من مصادرهم الرسمية، نوفمبر ٢٠٢٦)

| الخدمة | المجاني | كارت بنكي؟ | بيصحى امتى؟ | WebSocket |
|---|---|---|---|---|
| **Render** (السيرفر) | خدمة web واحدة، ٧٥٠ ساعة/شهر، 512MB / 0.1 CPU | **لأ** | بينام بعد ١٥ دقيقة بدون زيارات، بيصحى في ~دقيقة | مدعوم |
| **MongoDB Atlas M0** | 512MB، مشترك، للأبد | **لأ** | شغال دايمًا | — |
| Koyeb | خدمة واحدة 512MB | **أيوه** (يحجز ٢٩ دولار مؤقتًا ويخصم اشتراك) | بينام بعد ساعة | مدعوم |
| Fly.io | مفيش مجاني حقيقي للحسابات الجديدة | أيوه | — | مدعوم |
| Railway | كريدت تجربة بس | أيوه | — | مدعوم |
| Vercel / Netlify | ممتازين للواجهة بس | لأ | — | **مش للـAPI** (مفيش WebSocket) |

**ملاحظات لازم تسمعها بصراحة:**
- Render بيقول في توثيقه إن الخدمة المجانية **مش للإنتاج**. يعني تجربة حقيقية شغالة، بس أول ما تبدأ أوردرات بفلوس، ادفع ٧ دولار وخلاص.
- **النوم معناه**: أول زائر بعد فترة سكون بيستنى ~دقيقة. والشات والإشعارات على الموبايل بيبقوا واقفين وهو نايم (السيرفر هو اللي بيبعت الإشعار).
- **مفيش shell ولا أوامر لمرة واحدة** في الخطة المجانية. عشان كده `import-menu` و`create-admin` بنعملهم **من جهازك** على نفس الداتابيز (الخطوة ٢).
- **مفيش نسخ احتياطي** في Atlas المجاني. الخطوة ٨ بتقول تعمل إيه.
- **الملفات مش بتتحفظ على السيرفر** (الديسك مؤقت) — الصور بتروح Cloudinary أو برابط، وده اللي الكود بيعمله أصلًا.

---

## الخطوة ١ — داتابيز MongoDB Atlas (١٥ دقيقة)

1. افتح https://www.mongodb.com/cloud/atlas/register وسجّل بحساب Google أو إيميل.
2. اختار **Build a Database** (أو **Create**).
3. اختار **M0 — Free**، ومزوّد **AWS**، والمنطقة **Frankfurt (eu-central-1)** (أقرب حاجة لمصر وللاستضافة).
4. **Create Deployment**.
5. في شاشة **Security Quickstart**:
   - **Username/Password**: اكتب يوزر (مثلًا `freddo`) واعمل **Generate Secure Password**، **وانسخ الباسورد في مكان آمن** (هتحتاجه مرة واحدة).
   - **Add entries to your IP Access List**: اختار **Add My Current IP** **وكمان** زوّد `0.0.0.0/0` — ده مطلوب لأن Render مابيعطيكش IP ثابت. (أقل أمان، لكنه الشائع في الحالة دي.)
6. اضغط **Finish and Close** → **Go to Database**.
7. اضغط **Connect** على الكلاستر → **Drivers** → هتلاقي رابط شكله:
   `mongodb+srv://freddo:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
8. بدّل `<db_password>` بالباسورد بتاعك، و**قبل علامة `?`** زوّد اسم الداتابيز `/freddo`:
   `mongodb+srv://freddo:الباسورد@cluster0.xxxxx.mongodb.net/freddo?retryWrites=true&w=majority`
9. ده `MONGO_URI`. حطه في `server/.env` على جهازك دلوقتي (الخطوة ٢ محتاجاه).

## الخطوة ٢ — المنيو والأدمن (من جهازك، ١٠ دقايق)

الخطوة دي بتتعمل **مرة واحدة على جهازك** ومابتتكررش على الاستضافة، لأن الخطة المجانية مالهاش shell.

1. في `server/.env` على جهازك، حط على الأقل:
   ```
   MONGO_URI=الرابط اللي فوق
   JWT_ACCESS_SECRET=أي نص طويل عشوائي ٤٠ حرف
   JWT_REFRESH_SECRET=نص تاني مختلف بنفس الطول
   ADMIN_EMAIL=ايميلك
   ADMIN_PASSWORD=باسورد ٨ حروف على الأقل
   ADMIN_NAME=اسمك
   ```
2. من جذر المشروع:
   ```
   npm install
   npm run import-menu -w server            # تجربة، مفيش كتابة
   npm run import-menu -w server -- --apply # بيكتب المنيو الحقيقي (66 صنف)
   npm run import-content -w server -- --dry-run   # الأول: يقولك الناقص من غير ما يكتب
   npm run import-content -w server         # الترابيزات + الماركي + السوشيال + البانرات + كوبون WELCOME10
   npm run create-admin -w server           # بينشئ الأدمن من ADMIN_EMAIL/PASSWORD
   ```
   ⚠️ **ممنوع `npm run seed`** على داتابيز حقيقية — ده بيمسح ويعيد الزرع.
3. اتأكد إن الداتا دخلت: افتح Atlas → **Browse Collections** → داتابيز `freddo` → collection `menuitems` فيها ٦٦ صنف.

## الخطوة ٣ — الإيميل (Brevo) — ١٥ دقيقة

الإيميل **إجباري**: العميل لازم يأكد إيميله قبل ما يطلب، فمن غيره مفيش أوردرات.

1. سجّل في https://www.brevo.com (الخطة المجانية ٣٠٠ إيميل/يوم).
2. من القائمة: **Senders, Domains & IPs** → **Senders** → **Add a sender** → حط **نفس الإيميل** اللي هتبعت منه → هيجيلك لينك تأكيد على الإيميل → اضغطه.
   - الأفضل لاحقًا: **Domains** وتعمل تحقق للدومين، بس مش مطلوب دلوقتي.
3. من **SMTP & API** → تاب **SMTP** → هتلاقي:
   - `SMTP_HOST=smtp-relay.brevo.com`
   - `SMTP_PORT=587`
   - `SMTP_SECURE=false`
   - `SMTP_USER=` الإيميل اللي سجّلت بيه في Brevo
   - `SMTP_PASS=` الـ **SMTP key / Master password** (زرار **Generate a new SMTP key**)
4. في `server/.env`:
   ```
   MAIL_FROM="Freddo Cafe <الإيميل المتحقق منه>"
   ADMIN_NOTIFY_EMAIL=ايميلك
   ```
   `ADMIN_NOTIFY_EMAIL` ده اللي بياخد إيميل "طلب جديد / حجز جديد / رسالة جديدة". لو فاضي، الإيميلات دي مش هتتبعت ومفيش لوج بيقول كده (بقى فيه سطر في البوت بيقولك).
5. تجربة سريعة من جهازك: `npm run dev -w server` وبعدين اعمل أوردر من الموقع — لازم تلاقي إيميل تأكيد الطلب + إيميل "طلب جديد" على `ADMIN_NOTIFY_EMAIL`.

## الخطوة ٤ — Render (٢٠ دقيقة)

1. اعمل حساب على https://render.com بحساب GitHub (مش محتاج كارت).
2. **New +** → **Web Service** → **Build and deploy from a Git repository** → اختار ريبو `freddo` (لو مش ظاهر، اضغط **Configure account** واسمح لـ Render بالوصول للريبو).
3. املأ:
   - **Name**: `freddo` (هيبقى جزء من اللينك: `https://freddo.onrender.com`)
   - **Region**: **Frankfurt (EU Central)**
   - **Branch**: `main`
   - **Root Directory**: سيبه فاضي
   - **Runtime**: Node
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start -w server`
   - **Instance Type**: **Free**
   - **Health Check Path**: `/api/health`
4. **Environment Variables** → **Add from .env** (أو واحد واحد). الحد الأدنى اللي لازم يكون موجود:
   ```
   NODE_ENV=production
   MONGO_URI=...
   CLIENT_URL=https://freddo.onrender.com
   JWT_ACCESS_SECRET=...
   JWT_REFRESH_SECRET=...
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=...
   SMTP_PASS=...
   MAIL_FROM="Freddo Cafe <الإيميل المتحقق منه>"
   ADMIN_NOTIFY_EMAIL=...
   ```
   اختياري: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`، `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`، `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`.
   - **`NODE_ENV=production` مش اختياري**: عليه بيتوقف `trust proxy` (عشان redirect جوجل يطلع https والكوكي `Secure`) وخدمة الواجهة المبنية من نفس السيرفر.
   - **`CLIENT_URL` لازم يكون نفس لينك Render بالحرف** (بالـ https ومن غير `/` في الآخر).
5. **Create Web Service** واستنى البيلد (٣-٥ دقايق).
6. أول ما يخلص، افتح في التيرمنال بتاع Render (تاب **Logs**) واتأكد من السطور دي:
   ```
   [config] SMTP email: ON (smtp-relay.brevo.com)
   [config] push notifications: ON            (أو OFF مع أسماء المتغيرات الناقصة)
   [config] admin email: ON (1 address)       (أو OFF, ADMIN_NOTIFY_EMAIL missing)
   MongoDB connected: freddo
   ```

## الخطوة ٥ — التأكد إن كل حاجة واقفة (٥ دقايق)

1. `https://freddo.onrender.com/api/health` → لازم `{"success":true,...,"status":"ok","db":"ok"}`.
2. `https://freddo.onrender.com/` → الموقع بيفتح.
3. اعمل حساب عميل → استنى إيميل التأكيد → اضغطه → اعمل أوردر → اتأكد إن إيميل "طلب جديد" وصل الأدمن.
4. ادخل بحساب الأدمن → اللوحة → الجرس فيه إشعار الطلب.

## الخطوة ٦ — تسجيل الدخول بجوجل (١٠ دقايق، اختياري)

من غيرها الموقع شغال بالإيميل والباسورد. لو عايزها:

1. https://console.cloud.google.com → نفس المشروع اللي عملت فيه OAuth client (أو اعمل واحد جديد: **APIs & Services** → **Credentials** → **Create credentials** → **OAuth client ID** → **Web application**).
2. **Authorized JavaScript origins**:
   ```
   https://freddo.onrender.com
   ```
3. **Authorized redirect URIs**:
   ```
   https://freddo.onrender.com/api/auth/oauth/google/callback
   ```
   (لو الاسم مختلف، افتح `https://freddo.onrender.com/api/auth/oauth/status` وهو بيقولك الـ`redirectUri` الصح بالحرف — انسخه زي ما هو.)
4. **Save**، وبعدين حط `GOOGLE_CLIENT_ID` و`GOOGLE_CLIENT_SECRET` في متغيرات Render واعمل **Manual Deploy → Deploy latest commit** (أو **Restart**).
5. جرّب "الدخول بجوجل" من الموبايل.

## الخطوة ٧ — إشعارات الموبايل (١٠ دقايق، اختياري)

اللينك HTTPS أصلًا، فالمطلوب بس المفاتيح:

1. على جهازك من جذر المشروع: `npm run vapid-keys -w server` — هيطبع مفتاحين.
2. حطهم في Render: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, و`VAPID_SUBJECT=mailto:ايميلك`.
3. Restart، وبعدين من موبايلك: افتح الموقع → ادخل أدمن → الجرس → **"شغّل إشعارات الموبايل"** → وافق.
4. على الآيفون لازم الأول **Share → Add to Home Screen** وبعدين تفعّل من جوه التطبيق المضاف.

## الخطوة ٨ — خلّيه صاحي + نسخة احتياطية

**الصحّي (keep-alive):** الخدمة المجانية بتنام بعد ١٥ دقيقة بدون زيارات. حل مجاني: https://uptimerobot.com (مجاني، كل ٥ دقايق) → **Add New Monitor** → **HTTP(s)** → اللينك `https://freddo.onrender.com/api/health` → كل ١٠ دقايق.
- **الحسبة الصح:** ٧٥٠ ساعة/شهر. لو خليته صاحي ٢٤ ساعة = ~٧٤٤ ساعة، وده على الحد بالظبط وممكن يتعداه. الأفضل: فعّل المونيتور في ساعات العمل بس (٨ الصبح – ١٢ بالليل ≈ ٤٨٠ ساعة) وسيبه ينام بالليل.
- وهو نايم: مفيش إشعارات موبايل ومفيش شات لحظي، وأول زائر بيستنى ~دقيقة.

**نسخة احتياطية (مهمة):** Atlas المجاني مفيهوش نسخ تلقائي. كل أسبوع (أو بعد أي يوم فيه أوردرات كتير) على جهازك:
```
mongodump --uri="MONGO_URI بتاعك" --out=backup-2026-11-29
```
واحتفظ بالفولدر على جهازك أو Google Drive. (محتاج [MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools) مثبتة مرة واحدة.)

---

## أعطال شائعة وأسبابها

| العرض | السبب | الحل |
|---|---|---|
| أول زيارة بتاخد دقيقة | الخدمة كانت نايمة (طبيعي في المجاني) | مونيتور كل ١٠ دقايق في ساعات العمل |
| الدخول بيقع بعد ما أقفل الصفحة | `CLIENT_URL` مش مطابق للينك، أو الواجهة على دومين تاني | خلي كل حاجة على نفس لينك Render |
| `redirect_uri_mismatch` من جوجل | الـURI في الكونسول مش مطابق | انسخ `redirectUri` من `/api/auth/oauth/status` حرفيًا |
| مفيش إيميلات | SMTP غلط أو `MAIL_FROM` مش متحقق في Brevo | جرّب من جهازك، وشوف سطر `[mail] send failed` في اللوج |
| مفيش إشعار موبايل | `push notifications: OFF` في البوت، أو الإذن مرفوض | المفاتيح + السماح من المتصفح |
| الصور مش بترفع | Cloudinary مش متظبط | حط الثلاثة متغيرات، أو حط رابط صورة |
| `db":"down"` في health | IP مش مسموح في Atlas، أو `MONGO_URI` غلط | راجع Network Access واسم الداتابيز |

## إمتى تدفع ٧ دولار؟
- أول ما يبدأ ياخد أوردرات حقيقية بفلوس: Render Starter بيشيل النوم خالص (ومعاه إشعارات موبايل حقيقية ٢٤ ساعة).
- أول ما يحتاج دومين باسمه (`.com` ~١٠-١٢ دولار في السنة) — الشكل الاحترافي بيستاهل.
- الحاجات اللي مش مستعجلة: Cloudinary المدفوع، نسخ احتياطي مُدار، APM.
