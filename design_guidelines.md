# Design Guidelines: Accounting & Currency Exchange App

## Brand Identity

**Purpose**: A professional accounting application for managing money transfers, currency exchange, and account statements. Targets business owners and finance professionals who need reliable transaction tracking.

**Aesthetic Direction**: **Professional/Financial** - Trustworthy, organized, data-focused. Clean layouts with strong hierarchy, subtle depth, and confident use of color. Think banking apps but more modern and accessible.

**Memorable Element**: Bold accent color for transaction statuses combined with clear visual indicators (icons, badges) that make scanning financial data effortless at a glance.

## Architecture

### Authentication
**Required** - Financial data requires secure user accounts.
- Apple Sign-In (iOS required)
- Google Sign-In for cross-platform
- Include privacy policy & terms links
- Account deletion nested under Settings > Account > Delete (double confirmation)

### Navigation Architecture
**Tab Navigation** (4 tabs with floating action button for core action)

**Tabs**:
1. **Dashboard** - Overview of recent activity and balance
2. **Transfers** - Money transfer management
3. **Exchange** - Currency exchange rates and transactions
4. **Account** - Profile and settings

**Core Action**: Floating action button for "New Transaction" (overlays all tabs)

## Screen Specifications

### 1. Dashboard (Home Tab)
- **Purpose**: Quick overview of financial status
- **Header**: Transparent, title "Dashboard", right button (notifications bell icon)
- **Layout**: 
  - Scrollable root view
  - Top inset: headerHeight + Spacing.xl
  - Bottom inset: tabBarHeight + Spacing.xl
- **Components**:
  - Balance card (current balance with subtle gradient background)
  - Quick stats row (3 stat cards: total transfers, exchanges, pending)
  - Recent transactions list (last 5 items)
  - Empty state: empty-dashboard.png when no transactions
  
### 2. Transfers Screen
- **Purpose**: View and manage money transfers
- **Header**: Transparent, title "Transfers", right button (filter icon)
- **Layout**:
  - List view with pull-to-refresh
  - Top inset: headerHeight + Spacing.xl
  - Bottom inset: tabBarHeight + Spacing.xl
- **Components**:
  - Search bar below header
  - Transfer list items (recipient, amount, status badge, date)
  - Status badges: pending (yellow), completed (green), failed (red)
  - Empty state: empty-transfers.png
  
### 3. Exchange Screen
- **Purpose**: Currency exchange transactions and rates
- **Header**: Transparent, title "Exchange", right button (refresh icon)
- **Layout**:
  - Scrollable root view
  - Top inset: headerHeight + Spacing.xl
  - Bottom inset: tabBarHeight + Spacing.xl
- **Components**:
  - Exchange rate card (from/to currency selector with current rate)
  - Recent exchanges list
  - Empty state: empty-exchanges.png

### 4. Account Screen
- **Purpose**: User profile and app settings
- **Header**: Default navigation header, title "Account"
- **Layout**:
  - Scrollable form
  - Top inset: Spacing.xl
  - Bottom inset: tabBarHeight + Spacing.xl
- **Components**:
  - User avatar (avatar-1.png preset)
  - Display name field
  - Settings sections: Notifications, Language, Privacy, Support
  - Log out button (confirmation alert)

### 5. New Transaction Modal (Floating Action)
- **Type**: Native modal
- **Header**: Custom with "Cancel" (left), "Create" (right, submit button)
- **Layout**:
  - Scrollable form
  - Top inset: insets.top + Spacing.xl
  - Bottom inset: insets.bottom + Spacing.xl
- **Components**:
  - Transaction type selector (Transfer/Exchange)
  - Amount input
  - Currency selector(s)
  - Recipient field (if transfer)
  - Notes field
  - Submit button in header

### 6. Transaction Details Screen
- **Purpose**: View full transaction information
- **Header**: Default navigation with back button, title "Details"
- **Layout**:
  - Scrollable root view
  - Top inset: Spacing.xl
  - Bottom inset: Spacing.xl
- **Components**:
  - Status card with large status icon
  - Transaction details list (ID, date, amount, fees, recipient)
  - Action buttons: Share, Download receipt

## Design System

### Color Palette
- **Primary**: #0066FF (confident financial blue)
- **Accent Success**: #00C853 (completed transactions)
- **Accent Warning**: #FFB300 (pending)
- **Accent Error**: #FF3B30 (failed/cancelled)
- **Background**: #F8F9FA (soft neutral)
- **Surface**: #FFFFFF
- **Text Primary**: #1A1A1A
- **Text Secondary**: #6B6B6B
- **Border**: #E0E0E0

### Typography
- **Font**: Inter (Google Font) for clean, professional readability
- **Type Scale**:
  - Title: Inter Bold, 28pt
  - Headline: Inter SemiBold, 20pt
  - Body: Inter Regular, 16pt
  - Caption: Inter Regular, 14pt
  - Label: Inter Medium, 12pt

### Visual Design
- Icons: Feather icons from @expo/vector-icons
- Touchable feedback: Subtle opacity (0.7) on press
- Floating action button shadow:
  - shadowOffset: {width: 0, height: 2}
  - shadowOpacity: 0.10
  - shadowRadius: 2
- Card elevation: subtle border (1px, #E0E0E0) instead of shadows
- Status badges: filled backgrounds with white text

## Assets to Generate

1. **icon.png** - App icon with accounting/finance symbol (calculator or currency symbol)
2. **splash-icon.png** - Same as app icon for launch screen
3. **empty-dashboard.png** - Illustration of empty safe/vault, used on Dashboard when no transactions exist
4. **empty-transfers.png** - Illustration of paper airplane or transfer symbol, used on Transfers tab when list is empty
5. **empty-exchanges.png** - Illustration of currency symbols or coins, used on Exchange tab when list is empty
6. **avatar-1.png** - Default user avatar (professional silhouette), used in Account screen

**Asset Style**: Minimalist line illustrations with Primary color (#0066FF) on transparent background, consistent stroke width, professional and trustworthy aesthetic.