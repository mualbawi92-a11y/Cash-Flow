# محاسب - تطبيق محاسبي للموبايل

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
- **الحالة الحالية**: معطّل مؤقتاً - البرنامج مفتوح بدون اشتراك (لإعادة التفعيل: أرجع الكود الأصلي لـ getSubscriptionStatus)
- **النسخة التجريبية**: 100 عملية مجانية، بعدها يظهر نافذة الاشتراك
- **بعد انتهاء الحد**: يظهر نافذة الاشتراك ولا يمكن إضافة عمليات جديدة
- **تفعيل الاشتراك**: من الإعدادات → قسم "الاشتراك" → إدخال كود التفعيل
- **لإعادة تفعيل النظام**: أرجع الكود الأصلي لـ `getSubscriptionStatus()` في `client/lib/subscription.ts`

### لوحة تحكم الأكواد (Admin Panel)
- **الرابط**: `/admin` (مثال: https://your-domain.replit.app/admin)
- **كلمة المرور الافتراضية**: `admin123`
- **تغيير كلمة المرور**: أضف متغير البيئة `ADMIN_PASSWORD` بالقيمة المطلوبة

### آلية التفعيل:
1. **توليد كود**: من لوحة التحكم → "توليد كود" → يمكن إضافة اسم العميل وملاحظات
2. **إرسال الكود**: أرسل الكود للمستخدم عبر واتساب أو اتصال
3. **التفعيل**: المستخدم يدخل الكود في التطبيق → يتم ربط الكود بمعرف الجهاز
4. **الحماية**: الكود لا يمكن استخدامه على جهاز آخر بعد التفعيل
5. **إعادة التعيين**: يمكن إلغاء ربط الكود بالجهاز من لوحة التحكم (لنقله لجهاز جديد)

### الملفات:
- `client/lib/subscription.ts`: منطق الاشتراك وتتبع العمليات والتواصل مع السيرفر
- `client/hooks/useSubscription.ts`: Hook للاستخدام في الشاشات
- `client/components/SubscriptionModal.tsx`: نافذة طلب الاشتراك
- `server/routes.ts`: API endpoints للأكواد
- `server/templates/admin-panel.html`: لوحة التحكم

### قاعدة البيانات:
جدول `activation_codes`:
- `id`: معرف فريد
- `code`: كود التفعيل (يبدأ بـ MHA)
- `device_id`: معرف الجهاز المربوط
- `customer_name`: اسم العميل
- `is_used`: هل الكود مستخدم
- `created_at`: تاريخ الإنشاء
- `activated_at`: تاريخ التفعيل
- `notes`: ملاحظات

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

## Desktop Web Layout
- **Breakpoint**: `Platform.OS === 'web' && width >= 768px` → desktop mode
- **Header**: 60px fixed bar at top (left to right minus sidebar), shows company logo + name + welcome
- **Sidebar**: 220px fixed on the right with teal gradient (#0C7A66 → #063D33)
- **Content area**: `sceneContainerStyle: { paddingRight: 220, paddingTop: 60 }` to avoid overlap
- **Mobile**: original floating bottom tab bar with glass effect unchanged
- **Key file**: `client/components/WebDesktopTabBar.tsx`
- Uses `position: 'fixed'` (CSS) for sidebar and header to be viewport-relative

## Running the App
- **Frontend**: `npm run expo:dev` (port 8081)
- **Backend**: `npm run server:dev` (port 5000)
- Test on device: Scan QR code with Expo Go
