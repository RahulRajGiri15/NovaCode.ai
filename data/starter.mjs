// What every new Code mode project starts with: the files the preview needs
// before the AI has written anything.

import { SANDBOX_DEPENDENCIES } from "../lib/agent/sandbox.mjs";

export const STARTER_FILES = {
  "/public/index.html": {
    code: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Document</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`,
  },
  "/App.css": {
    code: `
@tailwind base;
@tailwind components;
@tailwind utilities;`,
  },
  "/tailwind.config.js": {
    code: `
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}`,
  },
  "/postcss.config.js": {
    code: `/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    tailwindcss: {},
  },
};

export default config;
`,
  },
};

export const STARTER_DEPENDENCIES = SANDBOX_DEPENDENCIES;

export const BUILD_IDEAS = [
  { label: "A to-do list", prompt: "A to-do list with due dates and a progress bar" },
  { label: "A budget tracker", prompt: "A monthly budget tracker with a spending chart" },
  { label: "A history quiz", prompt: "A history quiz with ten questions and a score" },
  { label: "A yoga booking page", prompt: "A booking page for a small yoga studio" },
];
