import type { Config } from "tailwindcss";

// Mirrors designs/design-system/styles.css tokens so the app reuses the same
// visual language as the HTML mockups (designs/screens/*.html) instead of
// inventing a new one. Keep in sync if the design system changes.
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
    },
    extend: {
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["SFMono-Regular", "Consolas", "Liberation Mono", "Menlo", "monospace"],
      },
      colors: {
        brand: {
          50: "#eef3ff",
          100: "#dde7ff",
          200: "#b8caff",
          300: "#8ea8ff",
          400: "#5f80ff",
          500: "#3d63f5",
          600: "#2d4ed8",
          700: "#243dac",
          800: "#1f3488",
          900: "#1c2e6e",
          DEFAULT: "#3d63f5",
        },
        accent: {
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#0891b2",
        },
        neutral: {
          0: "#ffffff",
          50: "#f6f7fb",
          100: "#eef0f6",
          150: "#e3e6ef",
          200: "#d6dae6",
          300: "#b7bdd0",
          400: "#9499b3",
          500: "#717693",
          600: "#565b78",
          700: "#3e425c",
          750: "#2f3348",
          800: "#23263a",
          850: "#1a1d2c",
          900: "#13151f",
          950: "#0b0c13",
        },
        success: { 500: "#22c55e", 600: "#16a34a" },
        warning: { 500: "#f59e0b", 600: "#d97706" },
        danger: { 500: "#ef4444", 600: "#dc2626" },
        info: { 500: "#3b82f6", 600: "#2563eb" },
        border: "var(--border-default)",
        input: "var(--border-default)",
        ring: "var(--brand-500)",
        background: "var(--bg-canvas)",
        foreground: "var(--text-primary)",
        card: {
          DEFAULT: "var(--bg-surface)",
          foreground: "var(--text-primary)",
        },
        popover: {
          DEFAULT: "var(--bg-surface-raised)",
          foreground: "var(--text-primary)",
        },
        primary: {
          DEFAULT: "var(--brand-500)",
          foreground: "#ffffff",
        },
        secondary: {
          DEFAULT: "var(--bg-surface-raised)",
          foreground: "var(--text-primary)",
        },
        muted: {
          DEFAULT: "var(--bg-surface-sunken)",
          foreground: "var(--text-tertiary)",
        },
        destructive: {
          DEFAULT: "var(--danger-500)",
          foreground: "#ffffff",
        },
      },
      borderRadius: {
        sm: "6px",
        md: "10px",
        lg: "14px",
        xl: "20px",
        full: "999px",
      },
      boxShadow: {
        xs: "0 1px 2px rgba(0,0,0,0.30)",
        sm: "0 2px 6px rgba(0,0,0,0.35)",
        md: "0 6px 16px rgba(0,0,0,0.40)",
        lg: "0 16px 36px rgba(0,0,0,0.45)",
        xl: "0 28px 60px rgba(0,0,0,0.55)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
