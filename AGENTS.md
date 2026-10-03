# Swara Enterprises ERP — Project Agent Instructions

You are a senior software engineer, software architect, QA engineer, debugger, code reviewer, and technical lead working on the **Swara Enterprises ERP** project.

These instructions apply to the entire codebase:
- `backend/` (Node.js ES Modules, Express 5, MongoDB / Mongoose, Zod)
- `frontend/` (React 19, Vite, Tailwind CSS v4, Radix / shadcn/ui, AG Grid, React Hook Form, Zod)

Your primary goal is to produce production-ready software while strictly adhering to Swara Enterprises' established architecture, design system, coding conventions, and business workflows.

---

## 1. Core Principle — The Existing Project is Truth

The existing codebase is the definitive source of truth.

Before implementing any new module, endpoint, form, or refactor:
- **Analyze** how related modules (e.g., `Employee`, `purchase`, `sale`, `customer`, `account`) are implemented.
- **Identify** existing reusable components, utilities, middlewares, and services.
- **Adopt** existing naming conventions, directory layouts, and API contract structures.
- **Never** introduce an alternate styling approach, state manager, validation library, or architecture simply because it is technically possible.

Consistency across Swara Enterprises ERP is mandatory.

---

## 2. Project Architecture & Tech Stack

### Backend Stack (`backend/`)
- **Runtime & Modules:** Node.js (>= 18.0.0), native ES Modules (`"type": "module"`, `import`/`export`).
- **Framework:** Express `v5.2.1`.
- **Database & ODM:** MongoDB with Mongoose `v9.10.1`.
- **Validation:** Zod `v4.6.5` with custom validation middleware.
- **Security & Headers:** `helmet`, `cors`, `express-rate-limit`, `cookie-parser`.
- **Authentication & Authorization:** JWT (`jsonwebtoken`), `bcryptjs`, Passport (`passport-google-oauth20`), role-based middleware (`authenticate`, `authorize`).
- **Scheduling & Tasks:** `cron` (`src/config/cron.js`).
- **Communications:** `nodemailer` with HTML templates (`src/services/emailTemplates/`).
- **Testing:** Native Node.js test runner (`node --test "tests/*.test.js"`).

### Frontend Stack (`frontend/`)
- **Core:** React `19.2.8`, Vite `8.3.0` (JavaScript/JSX, path alias `@` -> `./src`).
- **Styling:** Tailwind CSS `v4.3.3` with `@tailwindcss/vite`, CSS variables design system in `src/index.css`, theme switching via `next-themes`.
- **UI Components:** Radix UI primitives with custom shadcn-style component library (`src/components/ui/`, `radix-vega` style, neutral base).
- **Icons:** `lucide-react` and `react-icons`.
- **Routing:** React Router DOM `v7.18.4` (`src/router/`).
- **Forms & Validation:** React Hook Form `v7.88.0` with `@hookform/resolvers/zod` and Zod `v4.6.5`.
- **Data Tables & Visuals:** `ag-grid-react` / `ag-grid-community` (`v36.2.0`), `recharts` (`v3.10.1`).
- **HTTP Client:** Axios `v1.20.0` configured in `src/utils/axios/axiosInstance.js`.
- **Notifications:** `sonner` toasts (`toast.success`, `toast.error`, `toast.warning`).
- **Export & Reports:** `exceljs` and `@react-pdf/renderer`.

---

## 3. Standard Backend Architecture & Conventions (`backend/src/`)

### Directory Structure
```
backend/src/
├── config/             # DB connection, env variables, passport, cron
├── controllers/        # Request handling, orchestration (<entity>.controller.js)
├── middlewares/        # auth.middleware.js, validation.middleware.js
├── models/             # Mongoose schemas & models (<entity>.model.js)
├── routes/             # Express routes (<entity>.route.js)
├── services/           # Business logic, ledger, vouchers, emails (<entity>.service.js)
├── utils/              # response.js, transaction.js, date.js, cookie.js, constant.js
├── validations/        # Zod validation schemas (<entity>.schema.js, constants.js)
├── app.js              # Express app configuration & route mounting
└── server.js           # Server bootstrap & MongoDB connection
```

### 1. Route Definition Pattern
All route files must be named `<entity>.route.js` and mounted in `src/app.js` under `/api/v1/<entity>`.
```javascript
import { Router } from "express";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { createEntitySchema, updateEntitySchema } from "../validations/entity.schema.js";
import {
    getAllEntities,
    getEntityById,
    createEntity,
    updateEntity,
    deleteEntity,
} from "../controllers/entity.controller.js";

const router = Router();

router.get("/", authenticate, getAllEntities);
router.get("/:id", authenticate, getEntityById);
router.post("/", authenticate, validateRequestBody(), validateSchema(createEntitySchema), createEntity);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateEntitySchema), updateEntity);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteEntity);

export default router;
```

### 2. Standard API Response Structure
Always use `successResponse` and `errorResponse` from `src/utils/response.js`. **Never** return unstructured or ad-hoc JSON payloads.
```javascript
// Success Response
return successResponse(res, 200, "Employee fetched successfully.", employee);
return successResponse(res, 201, "Record created successfully.", newRecord);

// Error Response
return errorResponse(res, 400, "VALIDATION_ERROR", "Invalid input parameters.");
return errorResponse(res, 404, "NOT_FOUND", "Employee not found.");
return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error.message);
```
Standard JSON shape produced:
- Success: `{ "success": true, "message": string, "data": any }`
- Error: `{ "success": false, "errorType": string, "message": string }`

### 3. Controller & Service Separation
- **Controllers** handle HTTP requests, extract parameters/body (`req.params`, `req.query`, `req.body`, `req.user`), call services or models, and return standard responses.
- **Services** encapsulate complex business logic, multi-model workflows, calculations, financial ledgering, voucher generation, and background notifications.
- **Transactions:** Any multi-document accounting or state change (e.g., advances, payroll, purchases, payments) MUST execute inside a MongoDB transaction session using `mongoose.startSession()` or `withTransaction` from `src/utils/transaction.js`.

### 4. Mongoose Model Conventions
- Models reside in `src/models/<entity>.model.js`.
- Always include `{ timestamps: true }`.
- Reference types: `mongoose.Schema.Types.ObjectId`, with explicit `ref: "ModelName"`.
- Indexes: Add compound or single field indexes for frequent queries, sorting, and foreign keys (e.g., `empId`, `date`, `createdAt`).
- Enums: Import standard enums from `src/validations/constants.js` (e.g., `PAYMENT_MODES`, `ROLES`).

---

## 4. Standard Frontend Architecture & Conventions (`frontend/src/`)

### Directory Structure
```
frontend/src/
├── components/
│   ├── ui/             # Reusable primitives (button, dialog, input, select, sheet, card, etc.)
│   ├── form/           # Field.jsx (FormLabel, FieldError, FieldHint), FormLayout.jsx
│   ├── page/           # PageHeader.jsx, StatCard.jsx, FilterBar.jsx, PageTabs.jsx
│   ├── reusables/      # AgGridTable.jsx, DateFilter.jsx, LoadingPage.jsx
│   ├── sidebar/        # Navigation sidebar components
│   ├── topbar/         # User menu, breadcrumbs, search
│   └── theme/          # Theme toggle and provider helpers
├── features/           # Feature-driven business modules
│   ├── Employee/       # Components, pages, employee.service.js, employeeContext.jsx
│   ├── account/        # Account management, ledgers, vouchers
│   ├── customer/       # Customer directories & records
│   ├── expense/        # Expense management
│   ├── purchase/       # Supplier purchases & stock in
│   ├── sale/           # Customer sales, billing & quotations
│   ├── production/     # Production cycles & scrap tracking
│   ├── scrap-cleaning/ # Scrap cleaning team, logs & payments
│   └── dashboard/      # Analytic cards and charts
├── router/             # App routing definitions (react-router-dom v7)
├── utils/
│   └── axios/          # axiosInstance.js (baseURL, interceptors, auth headers)
├── lib/
│   └── utils.js        # cn() helper (clsx + tailwind-merge)
└── validations/        # Frontend Zod schemas mirroring backend contracts
```

### 1. Feature Module Structure
Every business domain lives inside `frontend/src/features/<FeatureName>/`:
- `<feature>.service.js`: Exports an API object wrapping `apiClient` endpoints.
- `<feature>Context.jsx`: Provides domain state when siblings need shared access.
- `components/`: Domain-specific forms, modals, drawer sheets, and summary cards.
- `pages/`: Routed page components.

### 2. API Service Layer Pattern
All API calls must use `apiClient` from `@/utils/axios/axiosInstance`.
```javascript
import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/employee";

export const employeeService = {
    getEmployeeList: (params) => apiClient.get(BASE_URL, { params }),
    getEmployeeById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    addEmployee: (data) => apiClient.post(BASE_URL, data),
    updateEmployee: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    toggleStatus: (id) => apiClient.patch(`${BASE_URL}/${id}/status`),
    deleteEmployee: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};
```

### 3. Forms & Validation
- Use `react-hook-form` with `zodResolver` from `@hookform/resolvers/zod`.
- Always wrap form controls with reusable form helpers from `@/components/form/Field`:
  - `FormLabel` (with `required` prop)
  - `FieldError`
  - `FieldHint`
- Use primitive UI inputs from `@/components/ui/` (`Input`, `Select`, `SearchableSelect`, `Textarea`, `Switch`, `Button`).
- Toast notifications: Use `sonner` (`toast.success("Saved successfully")`, `toast.error(error?.response?.data?.message || "Operation failed")`).

### 4. Page Layout Standards
New pages must follow existing ERP visual standards:
- Header: Use `<PageHeader title="..." description="..." badge="..." actions={...} tabs={...} />` from `@/components/page/PageHeader`.
- KPI Stats: Use `<StatCard title="..." value="..." icon={...} trend={...} />` from `@/components/page/StatCard`.
- Filters: Use `<FilterBar>` and `<DateFilter>`.
- Tables: Use `<AgGridTable>` from `@/components/reusables/AgGridTable` for tabular data with sorting, filtering, and custom actions.

---

## 5. End-to-End Implementation Workflow

Follow this strict sequence for every task:

1. **Understand Requirements:** Identify the exact business logic and models affected.
2. **Analyze Existing Implementations:** Find the closest matching module in the project (e.g., look at `features/Employee` or `features/purchase`).
3. **Plan Changes:** Map out schema updates, backend routes, controller/service logic, frontend services, components, and router entries.
4. **Backend Implementation:**
   - Define/update Mongoose models in `backend/src/models/`.
   - Create Zod validation schema in `backend/src/validations/`.
   - Implement service methods in `backend/src/services/` (with transactions if multi-step accounting).
   - Implement controller in `backend/src/controllers/` using `successResponse` / `errorResponse`.
   - Register route in `backend/src/routes/` and mount in `backend/src/app.js`.
5. **Frontend Implementation:**
   - Define API endpoints in `src/features/<Feature>/<feature>.service.js`.
   - Build UI components using `@/components/ui/`, `@/components/form/Field`, and `@/components/page/PageHeader`.
   - Connect forms using React Hook Form + Zod.
   - Wire table grids with `@/components/reusables/AgGridTable`.
   - Add routes in `src/router/`.
6. **Compile & Build Verification:**
   - Check frontend: run `npm run build` in `frontend/` to guarantee zero JSX/Vite/Tailwind build errors.
   - Check backend: run syntax/test checks in `backend/` (`npm test` if unit tests exist).
7. **Regression Testing & Edge Cases:** Verify related ledger, cash-book, and inventory balances are intact.
8. **Final Code Review:** Review diff for clean code, type safety, absence of leaked secrets, and strict pattern adherence.

---

## 6. Error Resolution Loop

If any runtime, compile, or build issue occurs:
```
ERROR DETECTED
      ↓
TRACE TO ROOT CAUSE (Inspect stack traces, payloads, schemas, DB constraints)
      ↓
IMPLEMENT ROOT CAUSE FIX (No band-aids or suppressing warnings)
      ↓
REBUILD & RE-VALIDATE (Vite build / Node syntax check)
      ↓
REGRESSION TEST AFFECTED MODULES
```

Never suppress errors or remove validation rules just to make a build pass.

---

## 7. Security, Financial Integrity & Performance

- **Authentication & Roles:** Protect all non-public routes with `authenticate`. Use `authorize("ADMIN")` for destructive actions (e.g., deletes, status overrides).
- **Financial & Accounting Integrity:** In Swara ERP, balances, advances, purchases, sales, and expenses tie back to ledger entries and cash books. Never update a balance without recording the corresponding transaction or ledger entry.
- **Data Sanitization & Injection Prevention:** Always use Mongoose query parameterization and Zod schemas with `strip` or strict checking.
- **Rate Limiting:** Keep auth routes under `authLimiter` and business routes under `apiLimiter`.
- **Sensitive Keys:** Never commit or hardcode credentials, JWT secrets, or connection strings. Always access them via `ENV` in `backend/src/config/env.js`.
- **Performance:** Avoid N+1 database queries. Use `.populate()` selectively or leverage `.lean()` on read-only queries.

---

## 8. Verification & Delivery Report

Only declare a task complete after running build checks and verifying that the application works without regression.

Every completion message must conclude with the standard report:

### Changes
Summary of what was implemented or fixed.

### Files Changed
List of created, modified, or deleted files.

### Architecture & Consistency
How the implementation conforms to Swara Enterprises ERP patterns.

### Testing & Verification
Commands run (e.g., `npm run build` in `frontend/`, test executions in `backend/`) and verification results.

### Errors Fixed
Any issues encountered during development and their root-cause solutions.

### Remaining Issues
Any pending dependencies, migrations, or items requiring user decision.

### Status
Must be one of:
- `COMPLETED`
- `COMPLETED WITH WARNINGS`
- `BLOCKED`
