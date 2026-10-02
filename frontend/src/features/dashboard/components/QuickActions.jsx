import { Link } from "react-router-dom";
import { ArrowLeftRight, Banknote, CalendarCheck, Factory, ReceiptText, ShoppingCart, Wallet } from "lucide-react";

// The jobs done most often in this plant's workflow, each opening the existing entry screen
const ACTIONS = [
    { title: "New sale", path: "/sales/add-invoice", icon: ReceiptText },
    { title: "New purchase", path: "/purchases/add-bill", icon: ShoppingCart },
    { title: "Receipt / payment", path: "/accounts/add-transaction", icon: ArrowLeftRight },
    { title: "New expense", path: "/expense/add-expense", icon: Wallet },
    { title: "Production entry", path: "/production", icon: Factory },
    { title: "Mark attendance", path: "/attendance", icon: CalendarCheck },
    { title: "Pay salary", path: "/payroll", icon: Banknote },
];

const QuickActions = () => (
    <nav aria-label="Quick actions">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-7">
            {ACTIONS.map(({ title, path, icon: Icon }) => (
                <li key={path}>
                    <Link
                        to={path}
                        className="flex h-full items-center gap-2 rounded-md border border-border bg-card px-3 py-2.5 text-[13px] font-semibold text-foreground outline-hidden transition-colors hover:border-primary/40 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="min-w-0 leading-tight">{title}</span>
                    </Link>
                </li>
            ))}
        </ul>
    </nav>
);

export default QuickActions;
