# Design Guidelines: Web Accounting & Currency Exchange App (Arabic RTL)

## Brand Identity

**Purpose**: Professional web-based accounting application for managing money transfers, currency exchange, and account statements. Targets Arabic-speaking business owners and finance professionals.

**Aesthetic Direction**: **Soft/Luxurious Minimalism** - Calm, modern, glass-like surfaces with subtle depth. Think premium banking dashboards with breathing room, gentle gradients, and sophisticated restraint. The glassmorphism creates a sense of layered transparency without overwhelming the financial data.

**Memorable Element**: Frosted glass cards that float above gradient backgrounds, combined with smooth hover animations that make financial data feel interactive and alive.

## Architecture

### Authentication
**Required** - Financial data requires secure accounts.
- Google Sign-In primary option
- Include privacy policy & terms links (Arabic)
- Account deletion: Settings > Account > Delete Account (double confirmation)

### Navigation Architecture
**Sidebar Navigation** (persistent left sidebar for desktop)

**Sidebar Items** (RTL: appears on RIGHT side):
1. **لوحة التحكم** (Dashboard) - Overview
2. **التحويلات** (Transfers) - Money transfers
3. **الصرافة** (Exchange) - Currency exchange
4. **الحساب** (Account) - Profile & settings

**Core Action**: Prominent "معاملة جديدة +" (New Transaction) button at top of sidebar, opens modal.

## Screen Specifications

### 1. Dashboard Screen
- **Purpose**: Financial overview with balance and recent activity
- **Layout**: 
  - Fixed sidebar (right side, RTL)
  - Main content area with wide margins (120px horizontal padding)
  - Grid layout: 3-column stats cards, 2-column recent sections
- **Components**:
  - Hero card: Current balance with gradient background (dark blue to lighter blue), glassmorphic overlay
  - Stats row: 3 glass cards (total transfers, exchanges, pending) with subtle icons
  - Two sections side-by-side: Recent Transfers + Recent Exchanges (glass cards with lists)
  - Empty state: empty-dashboard-web.svg in each section when no data

### 2. Transfers Screen
- **Purpose**: Full transfer history with filtering
- **Layout**:
  - Fixed sidebar
  - Search bar + filter dropdown (top, 80px from top edge)
  - Data table with glassmorphic container
- **Components**:
  - Search bar with icon (right-aligned placeholder text)
  - Filter dropdown: Status, Date range
  - Transfer table: Recipient, Amount, Currency, Status badge, Date, Actions (view icon)
  - Pagination controls at bottom
  - Status badges: pending (soft yellow), completed (soft green), failed (soft red) with subtle glow
  - Empty state: empty-transfers-web.svg centered

### 3. Exchange Screen
- **Purpose**: Currency exchange rates and transaction history
- **Layout**:
  - Fixed sidebar
  - Top: Exchange rate calculator card (glassmorphic, 600px max-width, centered)
  - Bottom: Exchange history table
- **Components**:
  - Rate calculator: From currency dropdown, to currency dropdown, current rate display with refresh icon
  - Exchange history table similar to Transfers
  - Empty state: empty-exchanges-web.svg

### 4. Account Screen
- **Purpose**: User profile and settings
- **Layout**:
  - Fixed sidebar
  - Centered content area (800px max-width)
  - Sections with glass cards
- **Components**:
  - Profile card: Avatar, display name (editable), email
  - Settings sections: Notifications, Language, Privacy, Support (each in separate glass card)
  - Log out button (bottom, with confirmation modal)

### 5. New Transaction Modal
- **Type**: Centered modal overlay (600px width) with backdrop blur
- **Layout**:
  - Modal header: "معاملة جديدة" title, close icon (right side for RTL)
  - Form fields with glass input styling
  - Submit button at bottom of modal
- **Components**:
  - Transaction type selector (pill-style toggle: Transfer/Exchange)
  - Amount input (large, centered)
  - Currency selectors with flags
  - Recipient field (conditional on type)
  - Notes textarea
  - Submit button: "إنشاء" (Create) with gradient background

### 6. Transaction Details Modal
- **Purpose**: View complete transaction information
- **Type**: Centered modal (700px width)
- **Layout**:
  - Header with transaction ID and close button
  - Status badge (large, centered at top)
  - Details grid: 2 columns
  - Action buttons at bottom (Share, Download receipt)
- **Components**:
  - Status icon with colored glow
  - Detail rows: Amount, Date, Fees, Recipient, Currency, Transaction ID
  - Action buttons with icons

## Design System

### Color Palette
- **Primary**: #1E3A8A (deep professional blue)
- **Primary Light**: #3B82F6 (for gradients, hover states)
- **Accent Success**: #10B981 (soft emerald)
- **Accent Warning**: #F59E0B (soft amber)
- **Accent Error**: #EF4444 (soft red)
- **Background**: Linear gradient: #F9FAFB to #E5E7EB (top to bottom)
- **Glass Surface**: rgba(255, 255, 255, 0.7) with backdrop-filter blur
- **Glass Border**: rgba(255, 255, 255, 0.5)
- **Text Primary**: #111827
- **Text Secondary**: #6B7280
- **Sidebar Background**: #FFFFFF with subtle shadow

### Typography
- **Font**: Tajawal (Google Font) - elegant Arabic font with excellent readability
- **Type Scale**:
  - Page Title: Tajawal Bold, 36px
  - Section Heading: Tajawal Bold, 24px
  - Card Title: Tajawal SemiBold, 18px
  - Body: Tajawal Regular, 16px
  - Caption: Tajawal Regular, 14px

### Visual Design
- **Icons**: Feather icons (mirrored for RTL where directional)
- **Glass Cards**: 
  - background: rgba(255, 255, 255, 0.7)
  - backdrop-filter: blur(12px)
  - border: 1px solid rgba(255, 255, 255, 0.5)
  - border-radius: 16px
  - box-shadow: 0 8px 32px rgba(31, 38, 135, 0.15)
- **Hover Effects**: 
  - Cards: translate up 4px, increase shadow
  - Buttons: brightness increase, scale 1.02
  - Table rows: background rgba(59, 130, 246, 0.05)
- **Gradients**: Use for hero cards and primary buttons (Primary to Primary Light, 135deg)
- **Spacing**: Generous margins (min 40px between cards, 120px page padding)

## Assets to Generate

1. **icon.png** - App icon: Calculator with Arabic numeral, simple geometric style
2. **splash-icon.png** - Same as icon for loading screen
3. **empty-dashboard-web.svg** - Minimalist illustration of safe/vault, soft blue gradient, used in Dashboard hero when no transactions
4. **empty-transfers-web.svg** - Paper airplane line art with dashed trail, used in Transfers table when empty
5. **empty-exchanges-web.svg** - Overlapping currency circles (subtle), used in Exchange history when empty
6. **avatar-1.png** - Default user avatar: Professional geometric pattern in primary blue, used in Account profile card

**Asset Style**: Minimalist line art with soft gradients using Primary/Primary Light colors, subtle and sophisticated, consistent 2px stroke width, transparent backgrounds.