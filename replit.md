# Smart Ledger - تطبيق محاسبي للموبايل

## Overview
تطبيق محاسبي متكامل للموبايل يتضمن إدارة الحسابات، الحوالات الواردة والصادرة، الإيداعات البنكية، القيود المزدوجة، والعمولات.

## Features

### الرئيسية (Dashboard)
- عرض الرصيد الإجمالي بالدولار مع بطاقة رصيد بتدرج لوني أخضر/تيل مع تأثير لمعة
- إحصائيات القبض والصرف
- إحصائيات العمولات المحققة والمدفوعة
- آخر المعاملات
- أزرار إجراءات سريعة (4 في كل صف): إرسال، إيداع، قيد مزدوج، صيرفة، قبض، صرف

### الحسابات (Accounts)
- إنشاء حسابات جديدة (عميل، مورد، بنك، صندوق)
- عرض كشف حساب لكل حساب
- تتبع الأرصدة (له / عليه)
- فلترة حسب الرصيد: الكل / له (دائن) / عليه (مدين)
- اختيار جهة اتصال من الهاتف عند إنشاء حساب جديد (expo-contacts)
- رسالة نجاح بعد إنشاء الحساب مع بقاء النموذج مفتوحاً
- **تعديل الحساب**: من الإعدادات → إدارة الحسابات → زر التعديل (القلم) - تعديل الاسم، الهاتف، العنوان، العملات
- **حساب أساسي/عادي**: تصنيف الحسابات كأساسية (isEssential) من شاشة التعديل في الإعدادات

### المعاملات (All Transactions)
- عرض جميع المعاملات (حوالات، إيداعات، قيود، قبض، صرف، صرف عملات)
- فلترة حسب نوع المعاملة
- فلترة حسب التاريخ (من تاريخ - إلى تاريخ)
- بحث في المعاملات
- عدد المعاملات المعروضة

### الحوالات (Transfers)
- **حوالات واردة**: تسجيل الحوالات المستلمة
- **حوالات صادرة**: تسجيل الحوالات المرسلة
- ربط الحوالات بالحسابات
- تصفية حسب النوع (الكل، واردة، صادرة)
- **العمولات**: محصلة (لنا) / علينا / بدون

### الإيداعات البنكية (Bank Deposits)
- تسجيل الإيداعات في البنوك
- تتبع اسم البنك والمبلغ
- **العمولات**: محصلة (لنا) / علينا / بدون
- إحصائيات الإيداعات والعمولات

### القيود المزدوجة (Journal Entries)
- نقل المبالغ بين حسابين
- تحديد الحساب المدين والدائن
- تحديث أرصدة الحسابات تلقائياً
- عرض القيود مع تفاصيل الحسابات

### المصاريف والأرباح (Profit & Loss)
- ملخص الأرباح: عمولات محققة
- ملخص المصاريف: عمولات مدفوعة
- صافي الربح/الخسارة
- إقفال: طرح المصاريف من الأرباح وتحويل الفرق لحساب محدد
- فلترة حسب العملة

### القيد المحاسبي (Accounting Entry)
- قيد متعدد الأطراف (أكثر من حسابين)
- كل سطر يحتوي: حساب، مدين، دائن، بيان
- اجمالي المدين لازم يساوي اجمالي الدائن (فرق الطرفين = 0)
- رقم قيد تلقائي + عملة + وصف عام
- إضافة وحذف أسطر ديناميكياً
- تحديث أرصدة جميع الحسابات المشاركة تلقائياً
- عرض بنود القيد في تفاصيل المعاملة
- يظهر في كشف حساب كل حساب مشارك

### بيع و شراء العملات (Currency Exchange)
- **نقدي**: يسجل على الصندوق مباشرة
- **آجل**: يسجل على حساب العميل ويرتبط بحساب "بيع و شراء العملات"
- **قيود متعددة العملات**: كل عملية تولّد قيدين تلقائياً (عملة أجنبية + دينار عراقي)
- الواجهة بسيطة: نوع العملية، العملة، الكمية، السعر بالدينار، الإجمالي
- الحسابات تدعم أرصدة متعددة العملات (balances object)

#### منطق صرف العملات (من منظور الصراف/المحل):
- **بيع عملة**: نبيع عملة أجنبية للزبون → الزبون يستلم عملة (دائن)، يدفع دينار (مدين)
- **شراء عملة**: نشتري عملة أجنبية من الزبون → الزبون يسلم عملة (مدين)، يستلم دينار (دائن)

#### مثال - بيع 100 دولار آجل (نبيع للزبون):
- حساب الزبون: +100 دولار (دائن - استلم عملة)، -132,000 دينار (مدين - عليه دينار)
- حساب التداول: -100 دولار (سلمنا عملة)، +132,000 دينار (لنا دينار)

#### مثال - شراء 100 دولار آجل (نشتري من الزبون):
- حساب الزبون: -100 دولار (مدين - سلم عملة)، +132,000 دينار (دائن - له دينار)
- حساب التداول: +100 دولار (استلمنا عملة)، -132,000 دينار (سلمنا دينار)

## Commission System (نظام العمولات)
- **محصلة (لنا)**: عمولات نحصل عليها من العميل - تُضاف للعمولات المحققة
- **علينا**: عمولات ندفعها - تُضاف للعمولات المدفوعة
- **بدون عمولة**: معاملة بدون عمولة
- العمولات تُنشأ تلقائياً عند تسجيل الحوالات والإيداعات

## Data Import (استيراد البيانات)
- **استيراد من إكسل**: من الإعدادات → "استيراد بيانات" → يقرأ ملفات Excel من مجلد attached_assets
- **ينشئ الحسابات**: تلقائياً من البيانات (عميل، بنك، صندوق، مورد)
- **ينشئ القيود**: كل معاملة تتحول لقيد مزدوج بالدينار العراقي
- **يحسب الأرصدة**: بعد الاستيراد يعيد حساب جميع الأرصدة تلقائياً
- **API Endpoint**: GET `/api/import/excel-data` يحلل ملفات Excel ويرجع JSON


## Subscription System (نظام الاشتراك)
- **الحالة الحالية**: **وضع مراجعة أبل مُفعّل** — `APPLE_REVIEW_MODE = true` في `client/lib/subscription.ts` يُخفي الاشتراك كلياً
- **لإعادة تفعيل الاشتراك بعد قبول أبل**: غيّر `APPLE_REVIEW_MODE` من `true` إلى `false` في `client/lib/subscription.ts` سطر 96
- **النسخة التجريبية**: 100 عملية مجانية، بعدها تظهر نافذة التفعيل
- **بعد انتهاء الحد**: يظهر نافذة التفعيل ولا يمكن إضافة عمليات جديدة
- **لإعادة تفعيل النظام**: أرجع الكود الأصلي لـ `getSubscriptionStatus()` في `client/lib/subscription.ts`

### آلية التفعيل الجديدة (بدون أكواد - Apple-friendly):
1. **تلقائي**: عند فتح التطبيق يُسجَّل معرف الجهاز (Device ID) في السيرفر تلقائياً
2. **المستخدم**: عند انتهاء التجريبي، يشوف نافذة بمعرف جهازه + زر واتساب يرسل المعرف تلقائياً
3. **الأدمن**: من لوحة التحكم → "طلبات التفعيل" → يشوف المعرف ويضغط "تفعيل الآن"
4. **التحقق**: المستخدم يضغط "التحقق من التفعيل" في النافذة → يُفتح البرنامج مباشرة
5. **الحماية**: التفعيل مرتبط بمعرف الجهاز (iOS vendorId / Android ID)

### لوحة التحكم (Admin Panel)
- **الرابط**: `/admin` (مثال: https://your-domain.replit.app/admin)
- **كلمة المرور الافتراضية**: `admin123`
- **تغيير كلمة المرور**: أضف متغير البيئة `ADMIN_PASSWORD` بالقيمة المطلوبة
- **قسم "طلبات التفعيل"**: يعرض الأجهزة التي فتحت التطبيق مع حالتها (معلق/مفعل)

### الملفات:
- `client/lib/subscription.ts`: منطق الاشتراك (registerDevice, checkServerActivation, getDeviceIdPublic)
- `client/hooks/useSubscription.ts`: Hook للاستخدام في الشاشات (يستدعي registerDevice عند التحميل)
- `client/components/SubscriptionModal.tsx`: نافذة التفعيل (Device ID + واتساب + تحقق)
- `server/routes.ts`: API endpoints (register-device, check-activation, admin/devices)
- `server/templates/admin-panel.html`: لوحة التحكم

### قاعدة البيانات:
جدول `activation_codes` (النظام القديم - لا يزال يعمل للتوافق):
- `code`, `device_id`, `customer_name`, `is_used`, `activated_at`, `subscription_type`

جدول `device_activations` (النظام الجديد):
- `id`: معرف فريد
- `device_id`: معرف الجهاز (فريد)
- `status`: pending | activated
- `customer_name`: اسم العميل (اختياري)
- `notes`: ملاحظات
- `subscription_type`: lifetime | annual
- `registered_at`: تاريخ التسجيل (تلقائي)
- `activated_at`: تاريخ التفعيل

## Tech Stack
- **Frontend**: React Native with Expo
- **Backend**: Express.js (for API serving)
- **Database**: PostgreSQL (for activation codes)
- **Storage**: AsyncStorage (local app data)
- **Navigation**: React Navigation 7+
- **UI**: Custom components with iOS liquid glass design
- **Icons**: Feather icons from @expo/vector-icons

## Project Structure
```
client/
├── components/     # Reusable UI components
├── constants/      # Theme and configuration
├── hooks/          # Custom React hooks
├── lib/            # Utilities and storage
├── navigation/     # Navigation configuration
│   ├── RootStackNavigator.tsx
│   ├── MainTabNavigator.tsx
│   ├── TransfersStackNavigator.tsx
│   ├── BankDepositsStackNavigator.tsx
│   └── JournalEntriesStackNavigator.tsx
├── screens/        # Screen components
│   ├── DashboardScreen.tsx
│   ├── TransfersScreen.tsx
│   ├── BankDepositsScreen.tsx
│   ├── JournalEntriesScreen.tsx
│   ├── NewTransferScreen.tsx
│   ├── NewBankDepositScreen.tsx
│   └── NewJournalEntryScreen.tsx
└── types/          # TypeScript types

server/
├── index.ts        # Express server entry
├── routes.ts       # API routes
└── storage.ts      # Server-side storage
```

## Transaction Types
- `transfer`: حوالة واردة
- `outgoing_transfer`: حوالة صادرة
- `bank_deposit`: إيداع بنكي
- `journal_entry`: قيد مزدوج
- `accounting_entry`: قيد محاسبي
- `receipt`: قبض
- `payment`: صرف
- `exchange`: صرف عملات

## Currencies Supported
USD, EUR, GBP, SAR, AED, KWD, IQD, JOD, EGP, TRY

## Desktop Web Layout (نسخة الويب)
- **Breakpoint**: `Platform.OS === 'web' && width >= 900px` → مود الديسكتوب
- **Architecture**: على الديسكتوب يُعرض `WebApp` مباشرةً بدلاً من React Navigation
- **Sidebar**: 240px على اليمين، تدرج تيل (#0C7A66 → #063D33)، مع الشعار واسم الشركة
- **Header**: 60px ثابت في الأعلى، خلفية بيضاء، يعرض عنوان الشاشة النشطة
- **Content area**: باقي العرض على اليسار بخلفية #F2F7F5 (خضراء فاتحة)
- **Mobile**: شريط تبويب سفلي بتأثير الزجاج العائم (بدون تغيير)
- **Key files**:
  - `client/components/web/WebApp.tsx` - المكوّن الرئيسي للديسكتوب
  - `client/components/web/WebSidebar.tsx` - الشريط الجانبي (تيل) + زر الإعدادات في الأسفل
  - `client/components/web/WebFormModal.tsx` - مكون مشترك للنماذج (AccountPickerField، CurrencySelect، ToggleGroup، SaveButton، FormRow)
  - `client/screens/web/` - شاشات الويب المخصصة (8 شاشات)
  - `client/constants/webTheme.ts` - ثيم الألوان (تيل بدلاً من الأزرق)
- **Font**: Tajawal من Google Fonts (محمّل ديناميكياً لواجهة الويب)
- **Web screens** تستخدم `useEffect` (لا `useFocusEffect`) لأنها خارج NavigationContainer

### شاشات الويب الكاملة (8 شاشات):
1. **WebDashboardScreen** - الرئيسية مع إحصائيات وبطاقة رصيد
2. **WebAccountsScreen** - قائمة الحسابات + كشف حساب لكل حساب (زر "كشف" على كل صف)
3. **WebTransfersScreen** - قائمة الحوالات + نموذج إضافة حوالة واردة/صادرة
4. **WebBankDepositsScreen** - قائمة الإيداعات + نموذج إضافة إيداع
5. **WebCurrencyExchangeScreen** - قائمة عمليات الصرف + نموذج بيع/شراء عملة (نقدي/آجل)
6. **WebCashTransactionsScreen** - قائمة القبض/الصرف + نموذج إضافة
7. **WebJournalEntriesScreen** - تبويبان: القيد المزدوج + القيود المحاسبية المتعددة (multi-line)
8. **WebSettingsScreen** - إعدادات الشركة + العملات النشطة + العملة الافتراضية

## Running the App
- **Frontend**: `npm run expo:dev` (port 8081)
- **Backend**: `npm run server:dev` (port 5000)
- Test on device: Scan QR code with Expo Go
