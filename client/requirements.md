## Packages
date-fns | Formatting timestamps for messages
framer-motion | Smooth entry animations for lists and pages
clsx | Utility for conditional class merging
tailwind-merge | Utility for merging tailwind classes safely
uuid | Generating mock webhook and message IDs for the simulator

## Notes
Tailwind Config - extend fontFamily:
fontFamily: {
  sans: ["var(--font-sans)"],
  mono: ["var(--font-mono)"],
}
Requires @shared/routes to export the API manifest exactly as defined.
Defaulting to dark mode palette based on aesthetic requirements.
