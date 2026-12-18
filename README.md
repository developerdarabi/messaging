# نجوا

رابط React برای ورود ایمیلی و گفتگوی دونفرهٔ نجوا. API مرکزی Next.js احراز هویت، گفتگو و ذخیرهٔ پیام را انجام می‌دهد. سرور پوشهٔ `backend` اعلان تغییر پیام را از طریق Socket.IO می‌فرستد.

## توسعه

در پوشهٔ `front-end`، `npm ci` و سپس `npm run dev` را اجرا کنید. Vite روی `http://localhost:5173` اجرا می‌شود. در صورت نیاز تنظیمات `.env.example` را در `.env.local` وارد کنید. `VITE_SOCKET_URL` باید با نشانی عمومی و پورت Express هماهنگ باشد.

API مرکزی باید روی `http://localhost:3000/api/messenger` در دسترس باشد. پیش از ورود، یک درخواست بدون توکن به `/auth/me` بفرستید. پاسخ مورد انتظار `401` با JSON است. پاسخ `404` یا HTML نشان می‌دهد باید نشانی پایه یا انتشار مسیر را بررسی کنید. مبدأ دقیق React، شامل طرح، میزبان و پورت، باید در `MESSENGER_ORIGINS` سرور Next.js و `SOCKET_ALLOWED_ORIGINS` سرور Express مجاز باشد.

در نسخهٔ منتشرشده، متغیرهای `VITE_MESSENGER_API_BASE_URL` و `VITE_SOCKET_URL` را هنگام build تنظیم کنید. نشانی `https://rayano.vercel.app/api/messenger` را پس از تأیید مسیر احراز هویت به کار ببرید.

## بررسی

`npm run build` و `npm run lint` در این پوشه اجرا می‌شوند. برای تست مرورگری، ابتدا در `backend` دستورهای `npm ci` و `npm run build` را اجرا کنید. سپس در `front-end` دستور `npm test` را اجرا کنید. تست با دو نشست جدا در Google Chrome و یک API آزمایشی محلی اجرا می‌شود. برای Microsoft Edge، `MESSENGER_BROWSER_CHANNEL=msedge` را در محیط تست تنظیم کنید.
