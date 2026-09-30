import PageHeader from "@/components/page/PageHeader";

const ModulePlaceholder = ({ title, category, description }) => {
    return (
        <div className="flex min-h-[450px] w-full flex-col gap-4 pb-10">
            <PageHeader
                title={title}
                badge={category}
                description={description || "Manage operations, records, and workflows for this section."}
            />

            {/* Content Area Placeholder Card */}
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card p-8 text-center select-none sm:p-12">
                <h3 className="text-base font-semibold text-foreground">{title} is coming soon</h3>
                <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                    This route is actively configured in <code className="font-mono font-medium text-foreground">AppRouter.jsx</code>. Replace this component with your feature page view when ready.
                </p>
            </div>
        </div>
    );
};

export default ModulePlaceholder;
