// What the preview sandbox has installed. The preview (Sandpack) and the
// agent's project check both read this list, so they can never disagree.

export const SANDBOX_DEPENDENCIES = {
  postcss: "^8",
  tailwindcss: "^3.4.1",
  autoprefixer: "^10.0.0",
  uuid4: "^2.0.3",
  "tailwind-merge": "^2.4.0",
  "tailwindcss-animate": "^1.0.7",
  // Pinned to the version this app itself has installed, because the check
  // validates icon names against that copy.
  "lucide-react": "0.471.2",
  "react-router-dom": "^7.1.1",
  firebase: "^11.1.0",
  "@google/generative-ai": "^0.21.0",
  "date-fns": "^4.1.0",
  "react-chartjs-2": "^5.3.0",
  "chart.js": "^4.4.7",
};

// Packages the agent is told about and allowed to import. The build-only
// ones (postcss, tailwindcss, autoprefixer) are left out on purpose.
export const IMPORTABLE_PACKAGES = Object.keys(SANDBOX_DEPENDENCIES).filter(
  (name) => !["postcss", "tailwindcss", "autoprefixer"].includes(name)
);
