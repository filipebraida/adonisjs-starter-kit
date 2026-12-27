import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The names globals.css adds: unknown, `text-title` would be merged as a colour.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { text: ["title"], shadow: ["card"] },
    classGroups: { h: ["h-control"], size: ["size-control"] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
