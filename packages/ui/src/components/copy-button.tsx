"use client";

import * as React from "react";
import { CheckIcon, CircleAlertIcon, CopyIcon } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center cursor-pointer rounded-md transition active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/65 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        muted: "bg-muted text-muted-foreground",
        destructive:
          "bg-destructive text-background shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
        outline:
          "border border-input/55 bg-card hover:bg-muted dark:bg-input/15 dark:hover:bg-input/25",
        secondary:
          "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
      },
      size: {
        default: "size-control rounded-lg [&_svg]:size-4",
        sm: "size-6 [&_svg]:size-3",
        md: "size-10 rounded-lg [&_svg]:size-5",
        lg: "size-12 rounded-xl [&_svg]:size-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type CopyButtonProps = Omit<
  React.ComponentProps<"button">,
  "children" | "content" | "onCopy"
> &
  VariantProps<typeof buttonVariants> & {
    content?: string;
    /** How long it says it copied. A failure stays until it is tried again, left or dismissed. */
    delay?: number;
    onCopy?: (content: string) => void;
    isCopied?: boolean;
    onCopyChange?: (isCopied: boolean) => void;
    /** Its accessible name, which an icon does not give: ready, and just copied. */
    label?: string;
    copiedLabel?: string;
    /** Shown beside it: that it could not, and what to do instead. */
    failedLabel?: string;
  };

const ICONS = { ready: CopyIcon, copied: CheckIcon, failed: CircleAlertIcon };

function CopyButton({
  content,
  className,
  size,
  variant,
  delay = 3000,
  onClick,
  onBlur,
  onCopy,
  isCopied = false,
  onCopyChange,
  label = "Copy",
  copiedLabel = "Copied",
  failedLabel = "Could not copy",
  ...props
}: CopyButtonProps) {
  const [result, setResult] = React.useState<keyof typeof ICONS>("ready");
  const resetRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  // Only the last attempt answers, and none once the button is gone.
  const attemptRef = React.useRef(0);
  const state = isCopied ? "copied" : result;
  const Icon = ICONS[state];

  React.useEffect(
    () => () => {
      attemptRef.current += 1;
      clearTimeout(resetRef.current);
    },
    [],
  );

  const forgetFailure = () =>
    setResult((current) => (current === "failed" ? "ready" : current));

  async function copy(text: string) {
    const attempt = ++attemptRef.current;
    forgetFailure();
    try {
      await copyToClipboard(text);
    } catch (error) {
      if (attempt !== attemptRef.current) return;
      console.error("Error copying command", error);
      clearTimeout(resetRef.current);
      setResult("failed");
      onCopyChange?.(false);
      return;
    }
    if (attempt !== attemptRef.current) return;
    setResult("copied");
    clearTimeout(resetRef.current);
    resetRef.current = setTimeout(() => {
      setResult("ready");
      onCopyChange?.(false);
    }, delay);
    // Out of the `try`: what they throw is the consumer's, not a failure to copy.
    onCopyChange?.(true);
    onCopy?.(text);
  }

  return (
    <>
      <Tooltip open={state === "failed"}>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-slot="copy-button"
            aria-label={state === "copied" ? copiedLabel : label}
            className={cn(buttonVariants({ variant, size }), className)}
            onClick={(event) => {
              // Safari does not focus a button that is clicked, and leaving it dismisses the failure.
              event.currentTarget.focus();
              if (isCopied) return;
              if (content) void copy(content);
              onClick?.(event);
            }}
            onBlur={(event) => {
              forgetFailure();
              onBlur?.(event);
            }}
            {...props}
          >
            <Icon
              className={cn(
                state !== "ready" && "animate-enter fade-in-0 zoom-in-50",
              )}
            />
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          sideOffset={4}
          collisionPadding={8}
          onEscapeKeyDown={forgetFailure}
        >
          {failedLabel}
        </TooltipContent>
      </Tooltip>
      <span role="status" className="sr-only">
        {state === "copied" && copiedLabel}
        {state === "failed" && failedLabel}
      </span>
    </>
  );
}

// `navigator.clipboard` is unavailable in insecure contexts (plain HTTP on
// non-localhost hosts). Fall back to the legacy `execCommand` trick so the
// button still works when the app is served over LAN IP or similar.
async function copyToClipboard(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }

  const focused = document.activeElement;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();

  try {
    const ok = document.execCommand("copy");
    if (!ok) throw new Error("execCommand copy failed");
  } finally {
    document.body.removeChild(textarea);
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}

export { CopyButton, buttonVariants, type CopyButtonProps };
