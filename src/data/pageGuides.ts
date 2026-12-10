export type PageGuideId =
  | 'dashboard'
  | 'inventory'
  | 'sales'
  | 'pos'
  | 'reports'
  | 'accounts'
  | 'settings'
  | 'profile';

export interface PageGuideAction {
  title: string;
  description: string;
}

export interface PageGuideTerm {
  term: string;
  meaning: string;
}

export interface PageGuideContent {
  id: PageGuideId;
  shortLabel: string;
  title: string;
  summary: string;
  actions: PageGuideAction[];
  steps: string[];
  terms: PageGuideTerm[];
  tips: string[];
}

export const PAGE_GUIDE_ORDER: PageGuideId[] = [
  'dashboard',
  'inventory',
  'sales',
  'pos',
  'reports',
  'accounts',
  'settings',
  'profile',
];

export const PAGE_GUIDES: Record<PageGuideId, PageGuideContent> = {
  dashboard: {
    id: 'dashboard',
    shortLabel: 'Dashboard',
    title: 'Dashboard Guide',
    summary:
      'Your daily snapshot of store operations and finances—sales performance, stock alerts, cash flow, upcoming bills, and safe-to-spend balance.',
    actions: [
      {
        title: 'Switch Overview & Budget views',
        description:
          'Use Overview for sales, inventory alerts, and store activity, or Budget to see net worth, cash flow, spending categories, and Safe-to-Spend.',
      },
      {
        title: 'Change the timeframe',
        description:
          'Pick This Month, Last Month, This Quarter, or Year to Date to compare how your store performs across periods.',
      },
      {
        title: 'Manage bills, goals & sinking funds',
        description:
          'Mark upcoming bills as paid, add new bills, or top up sinking funds so planned expenses are set aside ahead of time.',
      },
    ],
    steps: [
      'Check Overview first each morning for low-stock alerts and recent sales activity.',
      'Switch to Budget view whenever you want to inspect Safe to Spend, bills, and category spending.',
      'Mark paid bills off your Upcoming Bills list so cash reserves stay accurate.',
    ],
    terms: [
      {
        term: 'Net Worth',
        meaning: 'All your cash, bank, and investment accounts minus any credit balances or loans.',
      },
      {
        term: 'Safe to Spend',
        meaning: 'Cash remaining after reserving money for upcoming unpaid bills and savings funds.',
      },
      {
        term: 'Sinking Funds',
        meaning: 'Money set aside gradually for predictable future costs like rent, equipment, or restocking.',
      },
    ],
    tips: [
      'Click any bar in the Cash Flow chart or slice in the Spending chart to inspect exact figures.',
      'Every completed sale from Sales or Point of Sale updates your inventory and metrics automatically.',
    ],
  },

  inventory: {
    id: 'inventory',
    shortLabel: 'Inventory',
    title: 'Inventory Workspace Guide',
    summary:
      'Choose the product inventory catalog or stock planning tools, then manage items, monitor stock, and receive supplier restocks.',
    actions: [
      {
        title: 'Add or edit products',
        description:
          'Click Add Item to create a new product with its SKU, category, shelf location, supplier, unit cost, and reorder point.',
      },
      {
        title: 'Scan QR codes & print labels',
        description:
          'Tap Scan QR to scan a product label and jump straight to that item, or generate printable product QR tags from any item row.',
      },
      {
        title: 'Prepare restock & receive deliveries',
        description:
          'Use Prepare restock to review low or out-of-stock products and log supplier restock receipts with updated quantities and unit costs.',
      },
    ],
    steps: [
      'Start from Inventory home: open Product Inventory to manage the catalog, or Stock Planning to review restocks and related tools.',
      'Use the search bar or category and status filters to narrow down products quickly.',
      'Adjust stock quantities directly or record a supplier restock when deliveries arrive.',
      'Open Prepare restock whenever items show Low Stock or Out of Stock to plan supplier orders.',
    ],
    terms: [
      {
        term: 'SKU / Item Code',
        meaning: 'A short unique code used to identify, search, and QR-scan each product.',
      },
      {
        term: 'Reorder Point',
        meaning: 'The stock quantity where TallyLedger flags an item as Low Stock so you can restock in time.',
      },
      {
        term: 'Stock Value',
        meaning: 'Current units on hand multiplied by each item’s unit cost.',
      },
    ],
    tips: [
      'Customize visible fields and column labels in Settings → Inventory.',
      'Sales recorded in Sales or Point of Sale automatically deduct linked stock—no double entry required.',
    ],
  },

  sales: {
    id: 'sales',
    shortLabel: 'Sales',
    title: 'Sales Workspace Guide',
    summary:
      'Choose the existing sales register or the notebook workspace, where you can open a notebook or create a new one for handwritten sales.',
    actions: [
      {
        title: 'Record multi-item sales',
        description:
          'Click Add Sale to log a single or multi-line order, link inventory items for automatic stock deduction, or track utang/partial payments.',
      },
      {
        title: 'Import Notebook CSVs',
        description:
          'Upload a CSV spreadsheet of past notebook sales to preview and import historical rows into your Notebook Archive.',
      },
      {
        title: 'Scan QR & export CSVs',
        description:
          'Use Scan QR to add items or look up orders, and export your filtered sales history as a CSV spreadsheet.',
      },
    ],
    steps: [
      'Start from Sales home: open Existing Sales for the order register, or Notebook Sales to select or create a physical notebook.',
      'Filter sales by date range, channel, status, or search term to find any order.',
      'Choose Notebook Archive in the channel filter, then select a notebook to see only its linked sales.',
      'Click any sale row to inspect order lines, collect an utang payment, or update/void the order.',
      'Open a notebook and use its Sales section to review or void entries from that notebook only.',
      'Use Import notebook CSV when bringing historical paper logbook records into TallyLedger.',
    ],
    terms: [
      {
        term: 'Utang / Pending',
        meaning: 'Credit or partial-payment sales where a customer balance remains awaiting collection.',
      },
      {
        term: 'Order Group',
        meaning: 'Multiple item lines sharing the same order number so they commit and void together.',
      },
      {
        term: 'Notebook Archive',
        meaning: 'Historical sales imported from CSV spreadsheets and tagged separately from live POS sales.',
      },
    ],
    tips: [
      'Voiding a grouped order automatically restores stock for its linked inventory lines.',
      'Need a formatted report to print or share? Open Reports and click Sales Report PDF.',
    ],
  },

  pos: {
    id: 'pos',
    shortLabel: 'Point of Sale',
    title: 'Point of Sale Guide',
    summary:
      'Fast counter checkout for walk-in customers—build an order, apply discounts, accept payment, and post to your ledger in one click.',
    actions: [
      {
        title: 'Add items by tap or QR scan',
        description:
          'Click any product card to add it to the current ticket, or tap Scan QR to scan items directly into the cart.',
      },
      {
        title: 'Apply discounts & choose payment',
        description:
          'Select Cash, Card, or Transfer. For Cash orders, enter cash tendered to calculate exact change automatically.',
      },
      {
        title: 'Review shift history',
        description:
          'Open Sales Log to inspect recent receipts from your current shift without leaving the register.',
      },
    ],
    steps: [
      'Select products from the catalog (or scan their QR codes) and adjust quantities on the ticket.',
      'Optionally enter a customer name or apply a discount before selecting Cash, Card, or Transfer.',
      'Click Complete Sale to issue the receipt, deduct inventory stock, and record revenue automatically.',
    ],
    terms: [
      {
        term: 'Cash Tendered',
        meaning: 'The cash amount handed over by the customer; change due is calculated immediately.',
      },
      {
        term: 'Sales Log',
        meaning: 'A quick list of completed register receipts for checking recent totals or customer purchases.',
      },
      {
        term: 'Live Stock Deduction',
        meaning: 'Inventory quantities decrease the moment a sale is completed so you never oversell.',
      },
    ],
    tips: [
      'On mobile devices, switch cleanly between Register, Products, and Sales Log using the bottom tabs.',
      'Out-of-stock items are clearly marked so cashiers avoid ringing up unavailable products.',
    ],
  },

  reports: {
    id: 'reports',
    shortLabel: 'Reports',
    title: 'Reports Guide',
    summary:
      'Inspect financial performance, sales trends, expense variance, and stock valuation—or generate printable Sales Reports.',
    actions: [
      {
        title: 'Switch report tabs',
        description:
          'Move between Financial, Expenses, Inventory, and Sales views to examine every side of your business.',
      },
      {
        title: 'Generate custom Sales Reports',
        description:
          'Click Sales Report PDF to pick any period, filter by channel, edit summary notes, and download a clean PDF, PNG, or JPG copy.',
      },
      {
        title: 'Export CSV spreadsheets',
        description:
          'Click CSV to download the active report tab for accounting or sharing.',
      },
    ],
    steps: [
      'Choose Financial, Expenses, Inventory, or Sales in the top switcher depending on what you want to review.',
      'Click Sales Report PDF whenever you need a ready-to-share weekly, monthly, quarterly, annual, or custom-range sales report.',
      'Export as PDF for printing or PNG/JPG for quick messaging to partners and accountants.',
    ],
    terms: [
      {
        term: 'Net Savings / Profit',
        meaning: 'Total revenue or income minus cost of goods or expenses over the selected period.',
      },
      {
        term: 'Stock Valuation',
        meaning: 'Combined cost value of all current inventory units on hand.',
      },
      {
        term: 'Expense Variance',
        meaning: 'The difference between what you planned to spend in a category and what was actually spent.',
      },
    ],
    tips: [
      'Inside Sales Report PDF, you can customize the insights, challenges, and next steps before exporting.',
      'All charts and totals reflect live updates from Sales, Inventory, and Accounts.',
    ],
  },

  accounts: {
    id: 'accounts',
    shortLabel: 'Accounts',
    title: 'Accounts & Team Guide',
    summary:
      'Manage your financial ledger accounts, track balances and liabilities, and review workspace users.',
    actions: [
      {
        title: 'Track cash, bank & credit accounts',
        description:
          'Add checking, savings, investment, credit, or loan accounts to keep net worth and balances up to date.',
      },
      {
        title: 'Manage workspace users',
        description:
          'Admins can review user roles (Admin, Manager, Staff) and manage workspace access.',
      },
      {
        title: 'Filter by account type',
        description:
          'Switch between All, Assets, and Liabilities to focus on cash on hand or outstanding balances.',
      },
    ],
    steps: [
      'Add each store cash box, bank account, or credit line so Dashboard Net Worth reflects reality.',
      'Update balances after bank deposits, supplier payouts, or loan payments.',
      'Review team accounts regularly to keep workspace access accurate.',
    ],
    terms: [
      {
        term: 'Asset Account',
        meaning: 'Cash, checking, savings, or investment balances owned by the store.',
      },
      {
        term: 'Liability',
        meaning: 'Credit cards, supplier credit lines, or loans owed by the store.',
      },
      {
        term: 'Workspace Role',
        meaning: 'Access level (Admin, Manager, or Staff) assigned to each workspace user.',
      },
    ],
    tips: [
      'Keep your primary cash register or store bank account updated so Safe to Spend stays accurate.',
      'Use Edit Profile to update your own account name, contact details, or password.',
    ],
  },

  settings: {
    id: 'settings',
    shortLabel: 'Settings',
    title: 'Settings & Backups Guide',
    summary:
      'Customize your store branding, currency, sales & inventory preferences, shortcuts, and backups.',
    actions: [
      {
        title: 'General, Sales & Inventory preferences',
        description:
          'Rename your store, choose currency, set low-stock alerts, and toggle which fields appear in Sales and Inventory.',
      },
      {
        title: 'Keyboard shortcuts',
        description:
          'Configure quick keyboard shortcuts for adding sales, searching, and bulk editing.',
      },
      {
        title: 'Backups & reset',
        description:
          'Back up your store to Google Drive, download a backup file to your computer, or use Advanced web & desktop sync.',
      },
    ],
    steps: [
      'Use General to set your store name, currency symbol, and default reorder point.',
      'Customize Sales and Inventory sections to hide fields your store does not use.',
      'Open Backups & reset to save a Google Drive backup or download a backup file before making major changes.',
    ],
    terms: [
      {
        term: 'Google Drive Backup',
        meaning: 'A copy of your store data saved to your Google Drive whenever you click Back up now.',
      },
      {
        term: 'Backup File',
        meaning: 'A file downloaded to your computer that you can use to restore your store data anytime.',
      },
      {
        term: 'Web & Desktop Sync',
        meaning: 'Optional tool under Advanced for keeping your desktop app and online web store in sync.',
      },
    ],
    tips: [
      'Save a backup to Google Drive or your computer before importing large product lists.',
      'Google Drive backup and Web & desktop sync appear automatically when running the TallyLedger desktop app.',
    ],
  },

  profile: {
    id: 'profile',
    shortLabel: 'Profile',
    title: 'Profile & Security Guide',
    summary:
      'Update your personal contact details, review your assigned role, and change your account password.',
    actions: [
      {
        title: 'Edit personal details',
        description:
          'Update your display name, email, department, job title, and phone number across the workspace.',
      },
      {
        title: 'Change your password',
        description:
          'Enter your current password and a new password to keep your sign-in secure.',
      },
      {
        title: 'Review your role access',
        description:
          'Check your assigned role and account status.',
      },
    ],
    steps: [
      'Update any personal or contact fields and click Save Changes.',
      'Change your password regularly on shared store computers to keep your account protected.',
      'Use Sign Out when stepping away from a shared point-of-sale counter.',
    ],
    terms: [
      {
        term: 'Assigned Role',
        meaning: 'Your access level (Admin, Manager, or Staff) within the workspace.',
      },
      {
        term: 'Account Status',
        meaning: 'Indicates whether your workspace login is Active or Suspended.',
      },
    ],
    tips: [
      'Only Admins can promote or change other users’ role levels.',
      'Always sign out when stepping away from a shared store computer.',
    ],
  },
};
