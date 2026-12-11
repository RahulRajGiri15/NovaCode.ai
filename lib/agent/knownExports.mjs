// Real export names of packages whose imports the check validates.
// Kept apart from the rest so tests can run without loading the icon package.

import * as lucide from "lucide-react";

export const KNOWN_EXPORTS = {
  "lucide-react": new Set(Object.keys(lucide)),
};
