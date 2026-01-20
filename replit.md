# محاسب - تطبيق محاسبي للموبايل

## Overview
تطبيق محاسبي متكامل للموبايل يتضمن إدارة الحسابات، الحوالات، الصيرفة، القبض والصرف، والعمولات.

## Features

### الرئيسية (Dashboard)
- عرض الرصيد الإجمالي بالدولار
- إحصائيات القبض والصرف
- إحصائيات العمولات المحققة والمدفوعة
- آخر المعاملات

### الحسابات (Accounts)
- إنشاء حسابات جديدة (عميل، مورد، بنك، صندوق)
- عرض كشف حساب لكل حساب
- تتبع الأرصدة (له / عليه)

### النقدية (Cash)
- تسجيل عمليات القبض
- تسجيل عمليات الصرف
- عرض صافي النقدية
- ربط العمليات بالحسابات

### العمولات (Commissions)
- تسجيل عمولات محققة
- تسجيل عمولات مدفوعة
- عرض صافي العمولات
- تتبع العمولات قيد الانتظار

### الإعدادات (Settings)
- معلومات الحساب
- الإشعارات
- اللغة
- الخصوصية والأمان

## Tech Stack
- **Frontend**: React Native with Expo
- **Backend**: Express.js (for API serving)
- **Storage**: AsyncStorage (local)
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
├── screens/        # Screen components
└── types/          # TypeScript types

server/
├── index.ts        # Express server entry
├── routes.ts       # API routes
└── storage.ts      # Server-side storage
```

## Currencies Supported
USD, EUR, GBP, SAR, AED, KWD, IQD, JOD, EGP, TRY

## Running the App
- **Frontend**: `npm run expo:dev` (port 8081)
- **Backend**: `npm run server:dev` (port 5000)
- Test on device: Scan QR code with Expo Go
