import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import logoImg from "@/assets/logo.jpg";

import {
    HiOutlineEnvelope,
    HiOutlineLockClosed,
    HiOutlineEye,
    HiOutlineEyeSlash,
    HiOutlineArrowRight,
    HiOutlineShieldCheck,
    HiOutlineCircleStack,
    HiOutlineCpuChip,
    HiOutlineCodeBracket,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";
import { loginSchema } from "@/validations/auth.schema";

import { useAuth } from "../authContext";
import { getPostLoginPath } from "@/router/redirects";
import { errorFormatter } from "@/utils/errorFormatter";
import { Input } from "@/components/ui/input";

const DEFAULT_VALUES = {
    email: "vaibhu@gmail.com",
    password: "Vaibhu@123",
};

const Login = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();
    const [showPassword, setShowPassword] = useState(false);

    const websiteName =
        import.meta.env.VITE_API_CLIENT_NAME ||
        import.meta.env.VITE_API_WEB_NAME ||
        "vcode.dev";
    const companyName =
        import.meta.env.VITE_API_POWERED_BY ||
        import.meta.env.VITE_API_COMPANY_NAME ||
        "vcode.dev";
    const googleAuthUrl = `${(
        import.meta.env.VITE_API_URL || "http://localhost:8000/api"
    ).replace(/\/$/, "")}/v1/auth/google`;

    const {
        register,
        handleSubmit,
        clearErrors,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(loginSchema),
        mode: "onSubmit",
        defaultValues: DEFAULT_VALUES,
    });

    const emailField = register("email");
    const passwordField = register("password");

    const handleEmailChange = (event) => {
        if (errors.email) clearErrors("email");
        emailField.onChange(event);
    };

    const handlePasswordChange = (event) => {
        if (errors.password) clearErrors("password");
        passwordField.onChange(event);
    };

    const onSubmit = async (values) => {
        try {
            await login(values);
            toast.success("Welcome back!", {
                description: `Signed in to ${websiteName}`,
                style: {
                    color: "#15d47e",
                },
            });
            // Back to the page that sent the user here (or the dashboard)
            navigate(getPostLoginPath(location), { replace: true });
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, {
                description: message,
                style: {
                    color: "#dc2626",
                },
            });
        }
    };

    const handleGoogleLogin = () => {
        window.location.href = `${googleAuthUrl}?redirect_to=${encodeURIComponent(
            window.location.origin
        )}`;
    };

    return (
        <div className="min-h-screen w-full relative overflow-hidden bg-[#F8FAFC] dark:bg-background text-slate-800 dark:text-foreground font-sans antialiased flex flex-col justify-between selection:bg-rose-500/20 selection:text-rose-600">
            {/* Background Ambient Glows and Grid with Red-to-Pink Palette */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-32 -left-32 w-96 h-96 sm:w-200 sm:h-200 rounded-full bg-rose-500/10 dark:bg-rose-500/10 blur-3xl" />
                <div className="absolute -bottom-32 -right-32 w-96 h-96 sm:w-200 sm:h-200 rounded-full bg-pink-500/10 dark:bg-pink-500/10 blur-3xl" />

                <div
                    className="absolute inset-0 opacity-[0.035] dark:opacity-[0.05]"
                    style={{
                        backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
                        backgroundSize: "32px 32px",
                    }}
                />
            </div>

            {/* Main Layout (Left: Login, Right: Brand Showcase) */}
            <div className="relative z-10 min-h-screen flex flex-col lg:flex-row w-full">
                {/* ── LEFT SECTION: LOGIN FORM (45%) ── */}
                <section className="relative w-full lg:w-[45%] xl:w-[40%] min-h-screen flex flex-col justify-between items-center px-6 py-10 sm:px-10 border-r border-slate-200/60 dark:border-border/60">
                    <div className="w-full max-w-sm my-auto">
                        {/* Mobile Brand Header */}
                        <div className="lg:hidden flex flex-col items-center mb-6 text-center">
                            <div className="w-16 h-16 rounded-2xl bg-white dark:bg-card border border-slate-200 dark:border-border shadow-sm flex items-center justify-center p-2 mb-2.5">
                                <img
                                    src={logoImg}
                                    alt={`${websiteName} Logo`}
                                    className="w-full h-full object-contain rounded-xl"
                                />
                            </div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-foreground">
                                {websiteName}
                            </h1>
                        </div>

                        {/* Login Card */}
                        <div className="bg-white dark:bg-card border border-slate-200 dark:border-border rounded-2xl shadow-xl shadow-rose-950/[0.03] dark:shadow-black/20 p-7 sm:p-8">
                            <div className="mb-6">
                                <h2 className="text-2xl font-bold text-slate-900 dark:text-foreground tracking-tight">
                                    Welcome back
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-muted-foreground mt-1 font-medium">
                                    Sign in to access the {websiteName} portal.
                                </p>
                            </div>

                            {/* Form */}
                            <form
                                onSubmit={handleSubmit(onSubmit)}
                                className="space-y-4"
                                noValidate
                            >
                                {/* Email */}
                                <div>
                                    <label
                                        htmlFor="email"
                                        className="block text-xs font-semibold text-slate-700 dark:text-foreground/80 mb-1"
                                    >
                                        Username or Email
                                    </label>
                                    <div className="relative">
                                        <HiOutlineEnvelope className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-muted-foreground pointer-events-none" />
                                        <Input
                                            id="email"
                                            name="email"
                                            type="text"
                                            autoComplete="username"
                                            placeholder="Enter username or email"
                                            {...emailField}
                                            onChange={handleEmailChange}
                                            className={`pl-10`}
                                        />
                                    </div>
                                    {errors.email && (
                                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                            {errors.email.message}
                                        </p>
                                    )}
                                </div>

                                {/* Password */}
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label
                                            htmlFor="password"
                                            className="block text-xs font-semibold text-slate-700 dark:text-foreground/80"
                                        >
                                            Password
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                alert(
                                                    "Contact your IT Administrator to reset your password."
                                                )
                                            }
                                            className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                                        >
                                            Reset credentials?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <HiOutlineLockClosed className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-muted-foreground pointer-events-none" />

                                        <Input
                                            id="password"
                                            name="password"
                                            type={showPassword ? "text" : "password"}
                                            autoComplete="current-password"
                                            placeholder="Enter password"
                                            {...passwordField}
                                            onChange={handlePasswordChange}
                                            className={`pl-10 `}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-foreground transition-colors cursor-pointer rounded"
                                            aria-label={
                                                showPassword ? "Hide password" : "Show password"
                                            }
                                        >
                                            {showPassword ? (
                                                <HiOutlineEyeSlash className="w-4 h-4" />
                                            ) : (
                                                <HiOutlineEye className="w-4 h-4" />
                                            )}
                                        </button>
                                    </div>
                                    {errors.password && (
                                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                            {errors.password.message}
                                        </p>
                                    )}
                                </div>

                                {/* Submit Button */}
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="group w-full h-10 mt-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.99]"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <CgSpinner className="w-4 h-4 animate-spin" />
                                            <span>Signing in...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Sign in to Portal</span>
                                            <HiOutlineArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                                        </>
                                    )}
                                </button>
                            </form>

                            {/* Divider */}
                            <div className="relative my-4">
                                <div className="absolute inset-0 flex items-center">
                                    <div className="w-full border-t border-slate-200 dark:border-border" />
                                </div>
                                <div className="relative flex justify-center text-xs">
                                    <span className="bg-white dark:bg-card px-2 text-slate-400 dark:text-muted-foreground font-medium">
                                        or continue with
                                    </span>
                                </div>
                            </div>

                            {/* Continue with Google Button */}
                            <button
                                type="button"
                                // onClick={handleGoogleLogin}
                                className="w-full h-10 rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-sidebar hover:bg-sidebar/80 dark:hover:bg-sidebar/80 text-slate-700 dark:text-foreground text-sm font-semibold shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.99]"
                            >
                                <svg className="w-4.5 h-4.5" viewBox="0 0 24 24">
                                    <path
                                        fill="#4285F4"
                                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                                    />
                                    <path
                                        fill="#34A853"
                                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                                    />
                                    <path
                                        fill="#FBBC05"
                                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.03 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                                    />
                                    <path
                                        fill="#EA4335"
                                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                                    />
                                </svg>
                                <span>Continue with Google</span>
                            </button>

                            {/* Register Link */}
                            {/* <p className="mt-5 text-center text-xs text-slate-500 dark:text-muted-foreground">
                                Don&apos;t have an account?{" "}
                                <Link
                                    to="/register"
                                    className="font-semibold text-rose-600 dark:text-rose-400 hover:underline transition-colors"
                                >
                                    Register
                                </Link>
                            </p> */}
                        </div>
                    </div>

                    {/* Mobile Footer */}
                    <div className="lg:hidden w-full text-center text-xs text-slate-400 dark:text-muted-foreground py-3 border-t border-slate-200/60 dark:border-border/60 mt-4 flex items-center justify-between gap-1.5">
                        <span>© {new Date().getFullYear()} {websiteName}</span>

                        <div className="flex items-center gap-1">
                            <span>powered by</span> {" "}
                            <span className="font-medium text-slate-700 dark:text-foreground hover:text-rose-600">{companyName}</span>
                        </div>
                    </div>

                    <div className="mt-auto mb-3 text-center absolute bottom-0 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                        <p className="text-xs text-slate-500 dark:text-muted-foreground">
                            Version 1.0.0
                        </p>
                    </div>
                </section>

                {/* ── RIGHT SECTION: BRAND & HERO SHOWCASE (55%) ── */}
                <section className="hidden lg:flex lg:w-[55%] xl:w-[60%] flex-col justify-between p-12 xl:p-16 bg-white/40 dark:bg-card/40 backdrop-blur-xs">
                    {/* Company Badge */}
                    <div className="flex items-end justify-end gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-card border border-slate-200 dark:border-border shadow-xs flex items-center justify-center p-1.5 text-rose-600 dark:text-rose-400">
                            <HiOutlineCodeBracket className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-sm font-bold tracking-wider text-slate-900 dark:text-foreground uppercase">
                                {companyName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-muted-foreground font-medium">
                                Crafting Modern Software Solutions
                            </p>
                        </div>
                    </div>

                    {/* Center Showcase */}
                    <div className="my-auto max-w-lg mx-auto flex flex-col items-center text-center py-6">
                        {/* Logo Emblem */}
                        <div className="w-20 h-20 rounded-2xl bg-white dark:bg-card border border-slate-200 dark:border-border shadow-sm flex items-center justify-center p-2.5 mb-6">
                            <img
                                src={logoImg}
                                alt={`${websiteName} Logo`}
                                className="w-full h-full object-contain rounded-xl"
                            />
                        </div>

                        {/* Title */}
                        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-foreground">
                            {websiteName}
                        </h1>

                        {/* Description */}
                        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground max-w-md">
                            A centralized platform for managing raw materials, production operations,
                            inventory, dispatch, and enterprise workflows.
                        </p>

                        {/* 3 Capability Cards with Red/Rose/Pink themed accents */}
                        <div className="grid grid-cols-3 gap-3.5 w-full mt-8">
                            <div className="rounded-xl border border-slate-200 dark:border-border bg-white/80 dark:bg-card/80 p-3.5 text-left shadow-xs transition-all hover:border-rose-500/40">
                                <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-2.5">
                                    <HiOutlineShieldCheck className="w-4 h-4" />
                                </div>
                                <p className="text-xs font-bold text-slate-800 dark:text-foreground">Secure Access</p>
                                <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-0.5">Protected & audited</p>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-border bg-white/80 dark:bg-card/80 p-3.5 text-left shadow-xs transition-all hover:border-rose-500/40">
                                <div className="w-8 h-8 rounded-lg bg-pink-50 dark:bg-pink-500/10 text-pink-600 dark:text-pink-400 flex items-center justify-center mb-2.5">
                                    <HiOutlineCircleStack className="w-4 h-4" />
                                </div>
                                <p className="text-xs font-bold text-slate-800 dark:text-foreground">Centralized</p>
                                <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-0.5">One unified platform</p>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-border bg-white/80 dark:bg-card/80 p-3.5 text-left shadow-xs transition-all hover:border-rose-500/40">
                                <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mb-2.5">
                                    <HiOutlineCpuChip className="w-4 h-4" />
                                </div>
                                <p className="text-xs font-bold text-slate-800 dark:text-foreground">Connected</p>
                                <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-0.5">Operations ready</p>
                            </div>
                        </div>
                    </div>

                    {/* Desktop Footer */}
                    <div className="flex items-center justify-between pt-4 text-[11px] text-slate-500 dark:text-muted-foreground">
                        <p>
                            © {new Date().getFullYear()}{" "}
                            <span className="font-medium text-slate-900 dark:text-foreground">{websiteName}</span>
                        </p>

                        <p className="font-medium text-slate-500 dark:text-muted-foreground">
                            Powered by{" "}
                            <a
                                href="https://vcode.dev"
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] font-semibold text-slate-900 dark:text-foreground transition-colors hover:text-rose-600"
                            >
                                {companyName}
                            </a>
                        </p>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default Login;
