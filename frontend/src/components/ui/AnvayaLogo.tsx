import React from "react";

interface AnvayaLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  showDevanagari?: boolean;
  className?: string;
}

export const AnvayaLogo: React.FC<AnvayaLogoProps> = ({
  size = "md",
  showWordmark = true,
  showDevanagari = true,
  className = "",
}) => {
  const boxSize =
    size === "sm" ? "w-7 h-7" : size === "lg" ? "w-10 h-10" : "w-8 h-8";
  const textSize =
    size === "sm" ? "text-sm" : size === "lg" ? "text-xl" : "text-[17px]";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none group ${className}`}>
      <span
        className={`relative ${boxSize} rounded-xl flex items-center justify-center shrink-0 overflow-hidden shadow-md shadow-indigo-500/25 ring-1 ring-white/20 transition-transform duration-300 group-hover:scale-105`}
      >
        <svg
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="anvayaBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="52%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
            <linearGradient id="anvayaStroke" x1="10" y1="8" x2="30" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E0E7FF" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="10" fill="url(#anvayaBg)" />
          <path
            d="M20 8.5L30.5 29.5H25.2L22.9 24.6H17.1L14.8 29.5H9.5L20 8.5Z"
            fill="url(#anvayaStroke)"
            fillOpacity="0.96"
          />
          <path
            d="M20 14.8L21.9 19.6H18.1L20 14.8Z"
            fill="#4F46E5"
          />
          <circle cx="20" cy="8.5" r="2.3" fill="#67E8F9" />
          <circle cx="11.2" cy="29.5" r="2.1" fill="#FFFFFF" />
          <circle cx="28.8" cy="29.5" r="2.1" fill="#FFFFFF" />
        </svg>
      </span>

      {showWordmark && (
        <span className="inline-flex items-baseline gap-1.5 leading-none">
          <span
            className={`font-bold tracking-tight text-zinc-950 dark:text-white ${textSize}`}
            style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
          >
            anvaya<span className="text-indigo-500">.</span>
          </span>
          {showDevanagari && (
            <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 tracking-normal">
              अन्वय
            </span>
          )}
        </span>
      )}
    </span>
  );
};
