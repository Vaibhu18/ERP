import React, { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Switch } from "@/components/ui/switch";
import { HiOutlineSun, HiOutlineMoon } from "react-icons/hi2";

export const ThemeToggle = ({ className = "" }) => {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-8 w-20 rounded-lg bg-muted/30 animate-pulse" />;
  }

  const isDark = resolvedTheme === "dark";

  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border border-border/70 bg-card/70 hover:bg-card transition-all ${className}`}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <Switch
        checked={isDark}
        onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
        aria-label="Toggle theme"
        className="cursor-pointer data-checked:bg-white data-unchecked:bg-black"
      />
    </div>
  );
};

export default ThemeToggle;