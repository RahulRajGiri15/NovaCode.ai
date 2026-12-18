import { Loader2 } from "lucide-react";

export default function Spinner({ className = "h-4 w-4" }) {
  return <Loader2 className={`anim-spin keep-motion shrink-0 ${className}`} aria-hidden="true" />;
}
