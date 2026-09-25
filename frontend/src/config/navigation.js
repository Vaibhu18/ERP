import {
    RiDashboardLine,
    RiToolsLine,
    RiArchiveLine,
    RiRecycleLine,
    RiShoppingCartLine,
    RiFileList3Line,
    RiBankLine,
    RiTeamLine,
    RiBox3Line,
    RiBookletLine,
    RiBillLine,
    RiReceiptLine,
    RiBarChartBoxLine,
    RiArrowDownCircleLine,
    RiArrowUpCircleLine,
    RiExchangeDollarLine,
    RiUserLine,
    RiCalendarCheckLine,
    RiMoneyDollarCircleLine,
    RiWallet3Line,
    RiAddCircleLine,
    RiUserHeartLine,
    RiGroupLine,
} from "react-icons/ri";

export const NAVIGATIONS = [
    {
        label: "Overview",
        items: [
            {
                title: "Dashboard",
                path: "/dashboard",
                icon: RiDashboardLine,
                color: "text-emerald-400",
            },
        ],
    },

    {
        label: "Operations",
        items: [
            {
                title: "Production",
                path: "/production",
                icon: RiToolsLine,
                color: "text-orange-400",
            },

            {
                title: "Inventory",
                basePath: "/inventory",
                icon: RiArchiveLine,
                color: "text-blue-400",
                children: [
                    {
                        title: "Products",
                        path: "/inventory/products",
                        icon: RiBox3Line,
                    },
                    {
                        title: "Stock Ledger",
                        path: "/inventory/stock-ledger",
                        icon: RiBookletLine,
                    },
                ],
            },

            {
                title: "Scrap Cleaning",
                path: "/scrap-cleaning",
                icon: RiRecycleLine,
                color: "text-lime-400",
            },
        ],
    },

    {
        label: "Procurement",
        items: [
            {
                title: "Purchases",
                basePath: "/purchases",
                icon: RiShoppingCartLine,
                color: "text-cyan-400",
                children: [
                    {
                        title: "Purchase Bills",
                        path: "/purchases/bills",
                        icon: RiBillLine,
                    },
                    {
                        title: "Add Purchase Bill",
                        path: "/purchases/add-bill",
                        icon: RiAddCircleLine,
                    },
                ],
            },
        ],
    },

    {
        label: "Sales & CRM",
        items: [
            {
                title: "Sales",
                basePath: "/sales",
                icon: RiFileList3Line,
                color: "text-green-400",
                children: [
                    {
                        title: "Invoices",
                        path: "/sales/invoices",
                        icon: RiReceiptLine,
                    },
                    {
                        title: "Add Invoice",
                        path: "/sales/add-invoice",
                        icon: RiAddCircleLine,
                    },
                ],
            },

            {
                title: "Customers",
                basePath: "/customers",
                icon: RiTeamLine,
                color: "text-violet-400",
                children: [
                    {
                        title: "Farmers",
                        path: "/customers/farmers",
                        icon: RiUserHeartLine,
                    },
                    {
                        title: "Parties",
                        path: "/customers/parties",
                        icon: RiGroupLine,
                    },
                    {
                        title: "Add Customer",
                        path: "/customers/add-customer",
                        icon: RiAddCircleLine,
                    },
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
                icon: RiBankLine,
                color: "text-indigo-400",
                children: [
                    {
                        title: "Overview",
                        path: "/accounts/overview",
                        icon: RiBarChartBoxLine,
                    },
                    {
                        title: "Receivable",
                        path: "/accounts/receivable",
                        icon: RiArrowDownCircleLine,
                    },
                    {
                        title: "Payable",
                        path: "/accounts/payable",
                        icon: RiArrowUpCircleLine,
                    },
                    {
                        title: "Transactions",
                        path: "/accounts/transactions",
                        icon: RiExchangeDollarLine,
                    },
                ],
            },

            {
                title: "Expense",
                path: "/expense",
                icon: RiWallet3Line,
                color: "text-red-400",
            },
        ],
    },

    {
        label: "Attendance & Payroll",
        items: [
            {
                title: "Employees",
                path: "/employees",
                icon: RiUserLine,
                color: "text-rose-400",
            },
            {
                title: "Attendance",
                path: "/attendance",
                icon: RiCalendarCheckLine,
                color: "text-amber-400",
            },
            {
                title: "Payroll",
                path: "/payroll",
                icon: RiMoneyDollarCircleLine,
                color: "text-emerald-400",
            },
        ],
    },
];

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
