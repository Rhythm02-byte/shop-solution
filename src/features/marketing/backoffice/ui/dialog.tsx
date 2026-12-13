"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentProps,
  type RefObject,
} from "react";
import { cn } from "@/shared/utils/cn";

// The browser's own <dialog>: it traps focus and closes on Escape without another package.
type State = { open: boolean; onOpenChange: (open: boolean) => void };
const DialogState = createContext<State>({
  open: false,
  onOpenChange: () => {},
});

export function Dialog({
  children,
  ...state
}: State & { children: React.ReactNode }) {
  return <DialogState.Provider value={state}>{children}</DialogState.Provider>;
}

export function DialogContent({
  className,
  initialFocus,
  finalFocus,
  showCloseButton: _unused,
  children,
  ...props
}: ComponentProps<"dialog"> & {
  initialFocus?: RefObject<HTMLElement | null>;
  finalFocus?: () => HTMLElement | true;
  showCloseButton?: boolean;
}) {
  const { open, onOpenChange } = useContext(DialogState);
  void _unused;
  const ref = useRef<HTMLDialogElement>(null);
  // Kept in a ref: the caller passes a new function on every render.
  const after = useRef(finalFocus);
  useEffect(() => {
    after.current = finalFocus;
  });
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    initialFocus?.current?.focus();
    return () => {
      dialog.close();
      const target = after.current?.();
      if (target instanceof HTMLElement) target.focus();
    };
  }, [open, initialFocus]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      className={cn(
        "m-auto grid w-[calc(100%-2rem)] border shadow-lg backdrop:bg-black/30",
        className,
      )}
      {...props}
    >
      {children}
    </dialog>
  );
}

export const DialogHeader = ({
  className,
  ...props
}: ComponentProps<"div">) => (
  <div className={cn("flex flex-col gap-2", className)} {...props} />
);
export const DialogFooter = ({
  className,
  ...props
}: ComponentProps<"div">) => (
  <div
    className={cn("flex flex-wrap justify-end gap-2", className)}
    {...props}
  />
);
export const DialogTitle = ({ className, ...props }: ComponentProps<"h2">) => (
  <h2 className={cn("font-semibold", className)} {...props} />
);
export const DialogDescription = ({
  className,
  ...props
}: ComponentProps<"p">) => <p className={className} {...props} />;
