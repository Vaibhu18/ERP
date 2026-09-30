import {
    LayoutDashboard,
    Factory,
    RefreshCw,
    Package,
    ShoppingCart,
    ReceiptText,
    Users,
    UserPlus,
    Landmark,
    Wallet,
    ArrowLeftRight,
    IdCard,
    CalendarCheck,
    Banknote,
} from "lucide-react";

/**
 * Sidebar navigation, ordered along the plant's workflow.
 *
 * - `hideLabel` renders a group without its heading (Dashboard sits on its own).
 * - An item with `path` is a direct link; `basePath` keeps it active on sibling routes.
 * - Children marked `hidden` are routable pages kept out of the sidebar (they are
 *   reached from the Create menu) but still resolve in breadcrumbs.
 */
export const NAVIGATIONS = [
    {
        label: "Overview",
        hideLabel: true,
        items: [
            { title: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
        ],
    },

    {
        label: "Manufacturing",
        items: [
            { title: "Production", path: "/production", icon: Factory },
            { title: "Scrap Cleaning", path: "/scrap-cleaning", icon: RefreshCw },
            {
                title: "Inventory",
                basePath: "/inventory",
                icon: Package,
                children: [
                    { title: "Products", path: "/inventory/products" },
                    { title: "Stock Ledger", path: "/inventory/stock-ledger" },
                ],
            },
        ],
    },

    {
        label: "Purchase & Sales",
        items: [
            {
                title: "Purchases",
                path: "/purchases/bills",
                basePath: "/purchases",
                icon: ShoppingCart,
                children: [
                    { title: "Add Purchase Bill", path: "/purchases/add-bill", hidden: true },
                ],
            },
            {
                title: "Sales",
                path: "/sales/invoices",
                basePath: "/sales",
                icon: ReceiptText,
                children: [
                    { title: "Add Invoice", path: "/sales/add-invoice", hidden: true },
                ],
            },
            {
                title: "Customers",
                basePath: "/customers",
                icon: Users,
                children: [
                    { title: "Farmers", path: "/customers/farmers" },
                    { title: "Parties", path: "/customers/parties" },
                    { title: "Add Customer", path: "/customers/add-customer", hidden: true },
                ],
            },
        ],
    },

    {
        label: "Finance",
        items: [
            {
                title: "Accounts",
                basePath: "/accounts",
                icon: Landmark,
                children: [
                    { title: "Overview", path: "/accounts/overview" },
                    { title: "Receivables", path: "/accounts/receivable" },
                    { title: "Payables", path: "/accounts/payable" },
                    { title: "Transactions", path: "/accounts/transactions" },
                    { title: "Add Transaction", path: "/accounts/add-transaction", hidden: true },
                ],
            },
            {
                title: "Expenses",
                path: "/expense",
                basePath: "/expense",
                icon: Wallet,
                children: [
                    { title: "Add Expense", path: "/expense/add-expense", hidden: true },
                ],
            },
        ],
    },

    {
        label: "People",
        items: [
            { title: "Employees", path: "/employees", icon: IdCard },
            { title: "Attendance", path: "/attendance", icon: CalendarCheck },
            { title: "Payroll", path: "/payroll", icon: Banknote },
        ],
    },
];

/**
 * Actions behind the sidebar's "Create" button. `shortcut` is the key that
 * picks the action while the menu is open.
 */
export const CREATE_ACTIONS = [
    {
        label: "Purchase & Sales",
        items: [
            { title: "Sales invoice", path: "/sales/add-invoice", icon: ReceiptText, shortcut: "I" },
            { title: "Purchase bill", path: "/purchases/add-bill", icon: ShoppingCart, shortcut: "B" },
            { title: "Customer", path: "/customers/add-customer", icon: UserPlus, shortcut: "C" },
        ],
    },
    {
        label: "Finance",
        items: [
            { title: "Transaction", path: "/accounts/add-transaction", icon: ArrowLeftRight, shortcut: "T" },
            { title: "Expense", path: "/expense/add-expense", icon: Wallet, shortcut: "E" },
        ],
    },
    {
        label: "People",
        items: [
            { title: "Mark attendance", path: "/attendance", icon: CalendarCheck, shortcut: "A" },
        ],
    },
];

export const getVisibleChildren = (item) =>
    (item.children || []).filter((child) => !child.hidden);

export const isPathActive = (pathname, path) =>
    Boolean(path) && (pathname === path || pathname.startsWith(path + "/"));

/** True when the current route belongs to this item (or any of its pages). */
export const isItemActive = (pathname, item) =>
    isPathActive(pathname, item.basePath || item.path);

/**
 * Resolves current pathname to its navigation metadata (group, parent module, title, icon, color)
 */
export const getRouteDetails = (pathname) => {
    for (const group of NAVIGATIONS) {
        for (const item of group.items) {
            if (item.path && item.path === pathname) {
                return {
                    group: group.label,
                    parent: null,
                    title: item.title,
                    icon: item.icon,
                    color: item.color,
                    path: item.path,
                };
            }
            if (item.path && pathname.startsWith(item.path + "/")) {
                const subTitle = pathname
                    .split("/")
                    .pop()
                    .replace(/-/g, " ")
                    .replace(/\b\w/g, (c) => c.toUpperCase());
                return {
                    group: group.label,
                    parent: item.title,
                    parentPath: item.path,
                    title: subTitle,
                    icon: item.icon,
                    color: item.color,
                    path: pathname,
                };
            }
            if (item.children) {
                for (const child of item.children) {
                    if (child.path === pathname) {
                        return {
                            group: group.label,
                            parent: item.title,
                            parentPath: item.basePath,
                            title: child.title,
                            icon: child.icon || item.icon,
                            color: item.color,
                            path: child.path,
                        };
                    }
                }
            }
        }
    }
    return null;
};
