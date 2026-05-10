# Smart Ledger - تطبيق محاسبي للموبايل

## Overview
Smart Ledger هو تطبيق محاسبي شامل للموبايل يهدف إلى تبسيط إدارة المعاملات المالية للأفراد والشركات الصغيرة. يغطي التطبيق إدارة الحسابات، الحوالات، الإيداعات البنكية، القيود المزدوجة والمحاسبية، بالإضافة إلى نظام متكامل لإدارة العمولات وصرف العملات. يهدف المشروع إلى توفير حل محاسبي سهل الاستخدام وفعال، مع دعم متعدد العملات وإحصائيات مالية واضحة، مما يمكّن المستخدمين من تتبع أوضاعهم المالية بدقة ويسر.

## User Preferences
أفضل أن تكون جميع مخرجات الكود باللغة العربية. عند الحاجة إلى تغييرات كبيرة أو تأثيرات على الواجهة، يرجى سؤالي أولاً. أرغب في العمل بشكل تفاعلي، حيث تقدم لي الحلول خطوة بخطوة مع شرح واضح. أنا أقدّر الشرح المفصل للمفاهيم المعقدة.

## System Architecture

### UI/UX Decisions
- **General**: تصميم متجاوب يدعم الموبايل والويب ديسكتوب.
- **Mobile**: شريط تبويب سفلي بتأثير الزجاج العائم (liquid glass).
- **Desktop Web**:
    - **Breakpoint**: تفعيل وضع الديسكتوب عند عرض الشاشة الأكبر من 900 بكسل.
    - **Layout**: شريط جانبي (Sidebar) بعرض 240px على اليمين بتدرج لوني تيل (#0C7A66 → #063D33) وشعار الشركة. شريط علوي (Header) ثابت بارتفاع 60px بخلفية بيضاء لعرض عنوان الشاشة. منطقة محتوى رئيسية بخلفية #F2F7F5.
    - **Components**: استخدام مكونات ويب مخصصة مثل `WebApp.tsx`, `WebSidebar.tsx`, `WebFormModal.tsx`.
    - **Font**: استخدام خط Tajawal من Google Fonts.
    - **Screens**: 8 شاشات ويب مخصصة لتقديم تجربة متكاملة على الديسكتوب (WebDashboardScreen, WebAccountsScreen, WebTransfersScreen, WebBankDepositsScreen, WebCurrencyExchangeScreen, WebCashTransactionsScreen, WebJournalEntriesScreen, WebSettingsScreen).
- **Branding**: تدرج لوني أخضر/تيل للعناصر الرئيسية.
- **Icons**: استخدام أيقونات Feather من `@expo/vector-icons`.

### Technical Implementations
- **Account Management**: إنشاء حسابات بأنواع مختلفة (عميل، مورد، بنك، صندوق) مع تتبع الأرصدة (له/عليه) ودعم اختيار جهات الاتصال. دعم الحسابات الأساسية والعادية.
- **Transaction Types**: دعم شامل لأنواع المعاملات: حوالات (واردة وصادرة)، إيداعات بنكية، قيود مزدوجة، قيود محاسبية متعددة الأطراف، قبض وصرف، وصرف عملات، وحوالات شبكة (network_outgoing/network_incoming).
- **P2P Agent Network**: شبكة حوالات بين المكاتب عبر Peer ID فريد لكل مكتب. يُخزَّن الـ Peer ID في AsyncStorage. بيانات الحوالات في جدول `peer_transfers` بـ PostgreSQL. جدول عمولات متدرج لكل وكيل. تسليم الحوالات عبر رمز OTP صالح 30 دقيقة. الوكلاء يُخزَّنون محلياً في AsyncStorage (`@mohaseb_agents`). الوصول من الإعدادات أو الشاشة الرئيسية (ضمن التبويب المخفي `NetworkTab`).
- **Network Screens**: `AgentsScreen.tsx` (إدارة الوكلاء + شرائح العمولة)، `IncomingNetworkTransfersScreen.tsx` (استلام + تسليم OTP)، `NewNetworkTransferScreen.tsx` (إرسال حوالة لوكيل).
- **System Accounts**: حساب نظام `sys_pending_outgoing` ("حوالات صادرة لم تُسلَّم") يتتبع الحوالات الصادرة المعلقة حتى يؤكد الوكيل التسليم.
- **Multi-Currency**: دعم أرصدة متعددة العملات لكل حساب ومنطق صرف عملات معقد يتضمن قيوداً متعددة العملات (أجنبية ودينار عراقي).
- **Commission System**: نظام آلي لاحتساب العمولات (محصلة، علينا، بدون) عند تسجيل الحوالات والإيداعات.
- **Notifications**: نظام إشعارات لتنبيهات الاستحقاق وإعلانات النظام مع حالات لونية (متأخر/قريب/بعيد). شاشة `NotificationsScreen.tsx` تعرض تنبيهات الاستحقاق من AsyncStorage والإعلانات من `/api/announcements`. أيقونة الجرس في Dashboard تفتح الشاشة.
- **Admin Announcements**: جدول `announcements` في PostgreSQL. الأدمن ينشر إعلانات من لوحة التحكم، تظهر فوراً للمستخدمين في شاشة الإشعارات.
- **Transaction Limit System**: نظام حد مستقل (منفصل عن الاشتراك). الحد الافتراضي 100، الأدمن يعدّله عبر `PUT /api/admin/devices/:id/limit`. الحد -1 = غير محدود. `client/lib/usageLimit.ts` يحتوي المنطق.
- **Contact Info**: الأدمن يضبط WhatsApp/هاتف/فيسبوك/موقع من لوحة التحكم. يظهر في "تواصل معنا" بالإعدادات كروابط قابلة للضغط.
- **Profit & Loss**: ملخص للأرباح والخسائر مع إمكانية إقفال الحسابات.
- **Data Import**: استيراد البيانات من ملفات Excel لإنشاء الحسابات والقيود وتحديث الأرصدة تلقائياً.
- **Subscription System**:
    - **Mechanism**: نظام تفعيل يعتمد على معرف الجهاز (Device ID) بدون الحاجة لأكواد تفعيل يدوية للامتثال لمتطلبات Apple.
    - **Workflow**: تسجيل تلقائي للجهاز، طلب تفعيل عبر WhatsApp، تفعيل من لوحة التحكم الإدارية، وتحقق فوري للمستخدم.
    - **Trial**: 100 عملية مجانية قبل طلب التفعيل.
    - **Admin Panel**: لوحة تحكم إدارية (متاحة على `/admin`) لإدارة طلبات التفعيل وتغيير كلمة المرور عبر متغير بيئة (`ADMIN_PASSWORD`).

### System Design Choices
- **Frontend Framework**: React Native مع Expo لدعم متعدد المنصات (iOS, Android, Web).
- **Backend Framework**: Express.js لتقديم واجهات برمجة التطبيقات (API).
- **Database**: PostgreSQL لتخزين البيانات الحيوية مثل تفعيل الاشتراكات.
- **Local Storage**: AsyncStorage لتخزين البيانات المحلية للتطبيق.
- **Navigation**: React Navigation 7+ لإدارة تدفق الشاشات.

## External Dependencies
- **Expo**: لتطوير تطبيقات React Native متعددة المنصات.
- **expo-contacts**: لاختيار جهات الاتصال من الهاتف عند إنشاء حسابات.
- **PostgreSQL**: كقاعدة بيانات علائقية.
- **Express.js**: كإطار عمل للخادم (API).
- **React Navigation**: لإدارة التنقل داخل التطبيق.
- **@expo/vector-icons (Feather icons)**: لتوفير الأيقونات.
- **Google Fonts (Tajawal)**: لاستخدام خط مخصص في واجهة الويب.