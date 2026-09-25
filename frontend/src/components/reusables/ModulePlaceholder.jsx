import { Sparkles } from "lucide-react";

const ModulePlaceholder = ({ title, category, description }) => {
    return (
        <div className="flex flex-col gap-4 p-2 sm:p-4 md:p-6 min-h-[450px]">
            {/* Module Breadcrumb & Title Header */}
            <div className="flex flex-col gap-1 border-b border-border/50 pb-4">
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {category}
                    </span>
                    <span className="text-muted-foreground/40">•</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20">
                        <Sparkles className="size-2.5" /> Ready for Views
                    </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
                <p className="text-sm text-muted-foreground">
                    {description || "Manage operations, records, and workflows for this section."}
                </p>
            </div>

            {/* Content Area Placeholder Card */}
            <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 rounded-xl border border-dashed border-border/80 bg-background/60 text-center select-none">
                <div className="size-12 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20 flex items-center justify-center mb-3 text-sm font-bold shadow-xs">
                    ERP
                </div>
                <h3 className="text-base font-semibold text-foreground">{title}</h3>
                <p className="text-xs text-muted-foreground max-w-sm mt-1.5 leading-relaxed">
                    This route is actively configured in <code className="font-mono text-foreground font-medium">AppRouter.jsx</code>. Replace this component with your feature page view when ready.
                </p>
            </div>
        </div>
    );
};

export default ModulePlaceholder;
