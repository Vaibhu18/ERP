import logoImg from "@/assets/logo.jpg";
import { BRAND } from "@/config/brand";

/**
 * Full-screen loader for app start-up (session check) and other blocking waits.
 * Fades in after a short delay so fast checks never flash it.
 */
const LoadingPage = ({ message = "Checking your session", subtitle = "Preparing your workspace…" }) => (
    <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background px-6 text-foreground"
    >
        <div className="flex animate-in flex-col items-center text-center delay-150 duration-300 fade-in-0 fill-mode-backwards motion-reduce:animate-none">
            <span className="flex size-14 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white shadow-xs dark:border-transparent">
                <img src={logoImg} alt="" className="size-10 object-contain" />
            </span>

            <p className="mt-4 text-lg font-bold tracking-tight text-foreground">{BRAND.name}</p>
            <p className="text-xs font-medium text-muted-foreground">Enterprise Resource Planning</p>

            <div className="mt-8 h-1 w-44 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className="h-full w-2/5 animate-[loading-bar_1.4s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-60" />
            </div>

            <p className="mt-4 text-[13px] font-medium text-foreground">{message}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>

        <p className="absolute bottom-6 text-[11px] text-muted-foreground">Powered by {BRAND.poweredBy}</p>
    </div>
);

export default LoadingPage;
