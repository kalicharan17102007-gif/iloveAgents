
/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],

  darkMode: "class",

  theme: {
    screens: {
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },

    extend: {
      colors: {
        surface: {
          DEFAULT: "#0a0a0a",
          card: "#111111",
          input: "#1a1a1a",
          hover: "#1f1f1f",
          elevated: "#18181b",
        },

        accent: {
          DEFAULT: "#6366f1",
          hover: "#818cf8",
          active: "#4f46e5",
          muted: "rgba(99, 102, 241, 0.15)",
          glow: "rgba(99, 102, 241, 0.25)",
        },

        border: {
          DEFAULT: "#27272a",
          light: "#3f3f46",
          focus: "#6366f1",
        },

        text: {
          primary: "#f4f4f5",
          secondary: "#a1a1aa",
          muted: "#71717a",
          inverse: "#09090b",
        },

        success: "#22c55e",
        error: "#ef4444",
        warning: "#f59e0b",
        info: "#38bdf8",
      },

      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },

      fontSize: {
        "2xs": ["0.625rem", { lineHeight: "0.875rem" }],
      },

      boxShadow: {
        glow: "0 0 20px rgba(99, 102, 241, 0.15)",
        card: "0 8px 30px rgba(0, 0, 0, 0.25)",
        elevated: "0 12px 40px rgba(0, 0, 0, 0.4)",
      },

      borderRadius: {
        "4xl": "2rem",
      },

      backgroundImage: {
        "accent-gradient":
          "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
        "dark-gradient":
          "linear-gradient(180deg, #111111 0%, #0a0a0a 100%)",
      },

      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },

        "slide-up": {
          from: { opacity: "0", transform: "translateY(20px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },

        "pulse-glow": {
          "0%, 100%": {
            boxShadow: "0 0 5px rgba(99, 102, 241, 0.15)",
          },
          "50%": {
            boxShadow: "0 0 20px rgba(99, 102, 241, 0.35)",
          },
        },
      },

      animation: {
        "fade-in": "fade-in 0.3s ease-out",
        "slide-up": "slide-up 0.4s ease-out",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
      },

      transitionDuration: {
        250: "250ms",
        350: "350ms",
      },

      zIndex: {
        60: "60",
        70: "70",
        80: "80",
        90: "90",
      },
    },
  },

  plugins: [],
};
