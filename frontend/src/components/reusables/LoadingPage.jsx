import React from "react";
import logoImg from "@/assets/logo.svg";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";

const LoadingPage = ({
    message = "Loading",
    subtitle = "Preparing your workspace...",
}) => {
    const websiteName =
        import.meta.env.VITE_API_WEB_NAME || "VCODE.DEV";

    return (
        <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background text-foreground overflow-hidden ">
            {/* Background Grid Pattern & Ambient Glows */}
            <div className="pointer-events-none absolute inset-0">
                <div
                    className="absolute inset-0 opacity-[0.03] dark:opacity-[0.04]"
                    style={{
                        backgroundImage: `
                            linear-gradient(to right, currentColor 1px, transparent 1px),
                            linear-gradient(to bottom, currentColor 1px, transparent 1px)
                        `,
                        backgroundSize: "32px 32px",
                    }}
                />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_40%,rgba(16,185,129,0.06),transparent_40%)]" />
                <div className="absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-emerald-500/5 blur-3xl" />
                <div className="absolute -bottom-40 left-1/3 h-96 w-96 rounded-full bg-teal-500/5 blur-3xl" />
            </div>

            <div className="relative z-10 w-full max-w-md px-6">
                <div className="flex flex-col items-center text-center">
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-border/80 bg-card p-2.5 shadow-md backdrop-blur-md">
                        <img
                            src={logoImg}
                            alt={`${websiteName} Logo`}
                            className="h-full w-full object-contain"
                        />
                    </div>

                    <div className="mt-3.5 space-y-0.5">
                        <h1 className="text-base font-semibold tracking-tight text-foreground">
                            {websiteName}
                        </h1>
                        <p className="text-[11px] text-muted-foreground font-medium">
                            Enterprise Resource Planning
                        </p>
                    </div>
                </div>

                <div className="mt-8 rounded-2xl border border-border/70 bg-card/75 p-6 shadow-xl backdrop-blur-md">
                    <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <Spinner className="size-5 text-primary" />
                        </div>

                        <div className="min-w-0 flex-1">
                            <h2 className="text-sm font-semibold text-foreground tracking-tight">
                                {message}
                            </h2>
                            <p className="text-xs text-muted-foreground truncate">
                                {subtitle}
                            </p>
                        </div>
                    </div>

                    <div className="mt-6 space-y-3.5">
                        <div className="space-y-2">
                            <Skeleton className="h-3 w-4/5 rounded-full" />
                            <Skeleton className="h-2.5 w-3/5 rounded-full" />
                        </div>

                        <div className="grid grid-cols-3 gap-2.5 pt-2">
                            <div className="space-y-1.5 rounded-xl border border-border/40 bg-muted/40 p-2.5">
                                <Skeleton className="h-2.5 w-2/3 rounded-full" />
                                <Skeleton className="h-5 w-full rounded-md" />
                            </div>
                            <div className="space-y-1.5 rounded-xl border border-border/40 bg-muted/40 p-2.5">
                                <Skeleton className="h-2.5 w-3/4 rounded-full" />
                                <Skeleton className="h-5 w-full rounded-md" />
                            </div>
                            <div className="space-y-1.5 rounded-xl border border-border/40 bg-muted/40 p-2.5">
                                <Skeleton className="h-2.5 w-1/2 rounded-full" />
                                <Skeleton className="h-5 w-full rounded-md" />
                            </div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                            <Skeleton className="h-2.5 w-24 rounded-full" />
                            <Skeleton className="h-2.5 w-16 rounded-full" />
                        </div>
                    </div>

                    <div className="mt-6 space-y-2">
                        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                                className="absolute inset-y-0 w-2/5 rounded-full bg-gradient-to-r from-primary to-emerald-500 "
                                style={{
                                    animation:
                                        "loading 1.8s cubic-bezier(0.65, 0.815, 0.735, 0.395) infinite",
                                }}
                            />
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>Initializing system modules</span>
                            <span className="font-mono">Please wait...</span>
                        </div>
                    </div>
                </div>

                <p className="mt-6 text-center text-[11px] text-muted-foreground/70">
                    Protected & encrypted enterprise session
                </p>
            </div>

            <style>{`
                @keyframes loading {
                    0% {
                        left: -40%;
                        width: 35%;
                    }
                    50% {
                        left: 35%;
                        width: 50%;
                    }
                    100% {
                        left: 105%;
                        width: 35%;
                    }
                }
            `}</style>
        </div>
    );
};

export default LoadingPage;
