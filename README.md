# نجوا

رابط React برای ورود ایمیلی و گفتگوی دونفرهٔ نجوا. API مرکزی Next.js احراز هویت، گفتگو و ذخیرهٔ پیام را انجام می‌دهد. سرور پوشهٔ `backend` اعلان تغییر پیام را از طریق Socket.IO می‌فرستد.

## نسخهٔ اندروید نجوا

پروژهٔ android با Ionic React و Capacitor 6 ساخته شده است. حداقل نسخه Android 8 (API 26) است. نسخهٔ هدف API 34 است. رابط در APK قرار می‌گیرد و برای دریافت و ارسال پیام به اینترنت نیاز دارد. اپ از همان API و دامنهٔ مجاز وب استفاده می‌کند. فایل .env.android فقط نشانی‌های عمومی را دارد. نسخهٔ اندروید نشست جدا از مرورگر دارد.

برای ساخت در ویندوز، Node 22، JDK 17، Android SDK 34 و Build Tools 34.0.0 لازم است. از پوشهٔ front-end بعد از npm ci دستورهای زیر در دسترس‌اند.

- npm run android:sync برای ساخت رابط و همگام‌سازی افزونه‌ها
- npm run android:open برای باز کردن در Android Studio
- npm run android:build برای ساخت و بررسی امضای Najva.apk با Gradle 8.4
- در صورت نیاز به مخزن جایگزین، npm run android:build -- -InitScript .android-build/init.gradle از فایل محلی اختیاری Gradle استفاده می‌کند. در این سیستم این فایل موجود است و خودکار انتخاب می‌شود. در سیستم جدید از مخازن رسمی استفاده می‌شود. دستور ساخت، وظیفهٔ packageRelease را اجرا می‌کند. برای بررسی کامل Gradle شامل lint، اسکریپت android-release.ps1 را بدون سوییچ PackageOnly اجرا کنید.

کلید امضای نصب مستقیم در پوشهٔ محلی .android-build/signing قرار می‌گیرد. رمز فایل PKCS12 با Windows DPAPI و حساب جاری محافظت می‌شود. از کلید و رمز قابل بازیابی با روش امن پشتیبان بگیرید. این پوشه و رمز را به Git یا Vercel نفرستید. تغییر کلید مانع نصب نسخهٔ تازه روی نسخهٔ موجود خواهد شد. برای انتشارهای بعدی versionCode را در android/app/build.gradle افزایش دهید.

آزمون بومی اعلان‌ها در android-smoke است. برای ساخت تست با شناسهٔ جداگانه، از پوشهٔ front-end در PowerShell اجرا کنید. در صورت نیاز گزینهٔ آینهٔ محلی را به دستور Gradle اضافه کنید. فقط روی شبیه‌ساز آزمایشی اجرا شود.

```powershell
.\android\gradlew.bat -p android :app:packageDebug -I "$PWD/android-smoke/test.gradle"
adb -e install -r android/app/build/outputs/apk/debug/app-debug.apk
adb -e shell am instrument -w app.najva.messenger.smoke/app.najva.messenger.InboxSmoke
```

بعد از ورود زنگ را فعال کنید. در Android 13 به بالا مجوز اعلان را تأیید کنید. برای غیرفعال‌کردن اعلان از همان دکمه استفاده کنید. پیام‌ها با لمس طولانی قابل کپی یا اشتراک‌گذاری هستند. لمس اعلان گفتگوی مربوط را از فهرست باز می‌کند.

اعلان بومی هنگام اجرای برنامه از همگام‌سازی پیام‌ها استفاده می‌کند. وقتی برنامه بسته است JobScheduler با دورهٔ درخواستی ۱۵ دقیقه و شرط دسترسی به شبکه، پیام‌ها را از API می‌خواند. زمان اجرا به محدودیت باتری، Doze، سازنده و وضعیت اینترنت وابسته است. پس از Force Stop باید برنامه دوباره باز شود. پیام‌ها تا زمان اعتبار نشست دریافت می‌شوند. متن پیام در اعلان نمایش داده نمی‌شود. توکن جداگانهٔ کار پس‌زمینه با Android Keystore رمزگذاری شده است. نشست رابط همچنان در localStorage خصوصی WebView ذخیره می‌شود. خروج، کار پس‌زمینه و اعلان‌های این حساب را پاک می‌کند.

برای اعلان فوری پس از بسته‌شدن برنامه، پروژهٔ Firebase و ثبت توکن دستگاه در سرور مرکزی و ارسال FCM پس از ثبت پیام لازم است. هیچ کلید خصوصی سرور نباید وارد اپ شود.

## توسعه

در پوشهٔ `front-end`، `npm ci` و سپس `npm run dev` را اجرا کنید. Vite روی `http://localhost:5173` اجرا می‌شود. در صورت نیاز تنظیمات `.env.example` را در `.env.local` وارد کنید. `VITE_SOCKET_URL` باید با نشانی عمومی و پورت Express هماهنگ باشد.

API مرکزی باید روی `http://localhost:3000/api/messenger` در دسترس باشد. پیش از ورود، یک درخواست بدون توکن به `/auth/me` بفرستید. پاسخ مورد انتظار `401` با JSON است. پاسخ `404` یا HTML نشان می‌دهد باید نشانی پایه یا انتشار مسیر را بررسی کنید. مبدأ دقیق React، شامل طرح، میزبان و پورت، باید در `MESSENGER_ORIGINS` سرور Next.js و `SOCKET_ALLOWED_ORIGINS` سرور Express مجاز باشد.

در نسخهٔ منتشرشده، متغیرهای `VITE_MESSENGER_API_BASE_URL` و `VITE_SOCKET_URL` را هنگام build تنظیم کنید. نشانی `https://rayano.vercel.app/api/messenger` را پس از تأیید مسیر احراز هویت به کار ببرید.

## بررسی

`npm run build` و `npm run lint` در این پوشه اجرا می‌شوند. برای تست مرورگری، ابتدا در `backend` دستورهای `npm ci` و `npm run build` را اجرا کنید. سپس در `front-end` دستور `npm test` را اجرا کنید. تست با دو نشست جدا در Google Chrome و یک API آزمایشی محلی اجرا می‌شود. برای Microsoft Edge، `MESSENGER_BROWSER_CHANNEL=msedge` را در محیط تست تنظیم کنید.
