import { notFound } from "next/navigation";
import LabData from "@/components/providers/LabData";
import AppShell from "@/components/shell/AppShell";

// Pages for trying the site while developing: the real screens, with no
// account, keeping their work in this browser only. They do not exist on the
// live site. Building with ENABLE_LAB=1 keeps them in a local production
// build, for layout checks; the AI itself still needs a sign-in there.
export default function LabLayout({ children }) {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_LAB !== "1") notFound();
  return (
    <LabData>
      <AppShell>{children}</AppShell>
    </LabData>
  );
}
