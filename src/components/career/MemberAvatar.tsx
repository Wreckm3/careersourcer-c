import { useState } from "react";
import { avatarInitials } from "@/lib/profile/avatarImage";

export function MemberAvatar({ label, src, size = "md" }: {
  label: string;
  src?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState<string>();
  const sizes = { sm: "h-7 w-7 text-[10px]", md: "h-9 w-9 text-xs", lg: "h-20 w-20 text-xl" };
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary ${sizes[size]}`}>
    {src && src !== failed
      ? <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(src)} />
      : avatarInitials(label)}
  </span>;
}
