import { notFound } from "next/navigation";
import LabWorkspace from "@/components/custom/LabWorkspace";

// A page for trying the agent while developing. It does not exist on the
// live site. Building with ENABLE_LAB=1 keeps the page in a local production
// build, for layout checks; the AI itself still needs a sign-in there.
export default function LabPage() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_LAB !== "1") notFound();
  return <LabWorkspace />;
}
