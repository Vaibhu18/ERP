import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import ProtectedRoutes from "./ProtectedRoutes";
import PublicRoutes from "./PublicRoutes";
import Login from "@/features/auth/pages/Login";
import Register from "@/features/auth/pages/Register";
import Dashboard from "@/features/dashboard/pages/Dashboard";
import ModulePlaceholder from "@/components/reusables/ModulePlaceholder";
import { EmployeeProvider } from "@/features/Employee/employeeContext";
import Employee from "@/features/Employee/pages/Employee";
import Attendance from "@/features/Employee/pages/Attendance";
import Payroll from "@/features/Employee/pages/Payroll";
import { ProductionProvider } from "@/features/production/productionContext";
import Production from "@/features/production/pages/Production";
import Product from "@/features/production/pages/Product";
import Stock from "@/features/production/pages/Stock";
import { CustomerProvider } from "@/features/customer/customerContext";
import Customer from "@/features/customer/page/Customer";
import { AccountProvider } from "@/features/account/accountContext";
import Overview from "@/features/account/pages/Overview";
import Receivable from "@/features/account/pages/Receivable";
import Payable from "@/features/account/pages/Payable";
import Transaction from "@/features/account/pages/Transaction";
import { SaleProvider } from "@/features/sale/saleContext";
import Sale from "@/features/sale/pages/Sale";
import { PurchaseProvider } from "@/features/purchase/purchaseContext";
import Purchase from "@/features/purchase/pages/Purchase";

const AppRoutes = () => {
    return (
        <Routes>
            {/* ============================= PUBLIC ROUTES ============================= */}
            <Route element={<PublicRoutes />}>
                <Route path="/" element={<Login />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
            </Route>

            {/* ============================= PROTECTED ROUTES ============================= */}
            <Route element={<ProtectedRoutes />}>
                {/* 1. Overview */}
                <Route path="/dashboard" element={<Dashboard />} />

                {/* 2. Operations */}
                {/* 2. Operations (Production & Inventory) */}
                <Route
                    element={
                        <ProductionProvider>
                            <Outlet />
                        </ProductionProvider>
                    }
                >
                    <Route path="/production" element={<Production />} />
                    <Route path="/production/history" element={<Navigate to="/production" replace />} />
                    <Route path="/production/add-production" element={<Navigate to="/production" replace />} />

                    <Route path="/inventory" element={<Outlet />}>
                        <Route index element={<Navigate to="/inventory/products" replace />} />
                        <Route path="products" element={<Product />} />
                        <Route path="stock-ledger" element={<Stock />} />
                    </Route>
                </Route>

                <Route
                    path="/scrap-cleaning"
                    element={
                        <ModulePlaceholder
                            title="Scrap Cleaning"
                            category="Operations"
                            description="Monitor scrap recycling, cleaning batches, recovery metrics, and re-usable stock."
                        />
                    }
                />

                {/* 3. Procurement */}
                <Route
                    element={
                        <PurchaseProvider>
                            <Outlet />
                        </PurchaseProvider>
                    }
                >
                    <Route path="/purchases" element={<Outlet />}>
                        <Route index element={<Navigate to="/purchases/bills" replace />} />
                        <Route path="bills" element={<Purchase defaultTab="bills" />} />
                        <Route path="add-bill" element={<Purchase defaultTab="add" />} />
                    </Route>
                </Route>

                {/* 4. Sales & CRM */}
                <Route
                    element={
                        <SaleProvider>
                            <Outlet />
                        </SaleProvider>
                    }
                >
                    <Route path="/sales" element={<Outlet />}>
                        <Route index element={<Navigate to="/sales/invoices" replace />} />
                        <Route path="invoices" element={<Sale defaultTab="invoices" />} />
                        <Route path="add-invoice" element={<Sale defaultTab="add" />} />
                    </Route>
                </Route>

                <Route
                    element={
                        <CustomerProvider>
                            <Outlet />
                        </CustomerProvider>
                    }
                >
                    <Route path="/customers" element={<Outlet />}>
                        <Route index element={<Navigate to="/customers/farmers" replace />} />
                        <Route path="farmers" element={<Customer defaultType="Farmer" />} />
                        <Route path="parties" element={<Customer defaultType="Party" />} />
                        <Route path="add-customer" element={<Customer defaultTab="form" />} />
                    </Route>
                </Route>

                {/* 5. Finance */}
                <Route
                    element={
                        <CustomerProvider>
                            <AccountProvider>
                                <Outlet />
                            </AccountProvider>
                        </CustomerProvider>
                    }
                >
                    <Route path="/accounts" element={<Outlet />}>
                        <Route index element={<Navigate to="/accounts/overview" replace />} />
                        <Route path="overview" element={<Overview />} />
                        <Route path="receivable" element={<Receivable />} />
                        <Route path="payable" element={<Payable />} />
                        <Route path="transactions" element={<Transaction />} />
                        <Route path="add-transaction" element={<Transaction defaultTab="add" />} />
                    </Route>
                </Route>

                <Route
                    path="/expense"
                    element={
                        <ModulePlaceholder
                            title="Expense Management"
                            category="Finance"
                            description="Track recurring operational expenses, utility bills, factory overheads, and petty cash."
                        />
                    }
                />

                {/* 6. Attendance & Payroll */}
                <Route
                    element={
                        <EmployeeProvider>
                            <Outlet />
                        </EmployeeProvider>
                    }
                >
                    <Route
                        path="/employees"
                        element={<Employee />}
                    />
                    <Route
                        path="/attendance"
                        element={<Attendance />}
                    />
                    <Route
                        path="/payroll"
                        element={<Payroll />}
                    />
                </Route>

                {/* Fallback 404 → redirect to Dashboard */}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
        </Routes>
    );
};

export default AppRoutes;
