import React from "react";
import { motion } from "framer-motion";

interface ModuleHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

export const ModuleHeader: React.FC<ModuleHeaderProps> = ({
  icon,
  title,
  subtitle,
  badge,
  actions,
}) => (
  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
    <div className="flex items-start gap-3.5">
      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            {title}
          </h1>
          {badge}
        </div>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 max-w-2xl">
          {subtitle}
        </p>
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const ModuleShell: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = "",
}) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.22, ease: "easeOut" }}
    className={`space-y-6 ${className}`}
  >
    {children}
  </motion.div>
);
