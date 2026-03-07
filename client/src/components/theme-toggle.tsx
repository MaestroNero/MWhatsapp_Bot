/**
 * Theme Toggle Component
 */

import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme } from "@/lib/theme-provider";

export function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();

  return (
    <div className="flex items-center gap-1 bg-input rounded-lg p-1">
      <button
        onClick={() => setTheme("light")}
        className={`p-2 rounded-md transition-colors ${
          theme === "light"
            ? "bg-primary text-primary-foreground"
            : "hover:bg-accent text-muted-foreground"
        }`}
        title="فاتح"
      >
        <Sun className="w-4 h-4" />
      </button>
      <button
        onClick={() => setTheme("dark")}
        className={`p-2 rounded-md transition-colors ${
          theme === "dark"
            ? "bg-primary text-primary-foreground"
            : "hover:bg-accent text-muted-foreground"
        }`}
        title="داكن"
      >
        <Moon className="w-4 h-4" />
      </button>
      <button
        onClick={() => setTheme("system")}
        className={`p-2 rounded-md transition-colors ${
          theme === "system"
            ? "bg-primary text-primary-foreground"
            : "hover:bg-accent text-muted-foreground"
        }`}
        title="تلقائي"
      >
        <Monitor className="w-4 h-4" />
      </button>
    </div>
  );
}
