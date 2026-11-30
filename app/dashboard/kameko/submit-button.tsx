"use client";

import type { MouseEvent } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

type SubmitButtonProps = Omit<React.ComponentProps<typeof Button>, "type"> & {
  pendingLabel?: string;
  confirmMessage?: string;
};

export function SubmitButton({
  children,
  disabled,
  pendingLabel = "Memproses...",
  confirmMessage,
  onClick,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event);
    if (
      !event.defaultPrevented &&
      confirmMessage &&
      !window.confirm(confirmMessage)
    ) {
      event.preventDefault();
    }
  }

  return (
    <Button
      type="submit"
      {...props}
      disabled={disabled || pending}
      aria-disabled={disabled || pending}
      onClick={handleClick}
      className={`min-h-11 ${props.className ?? ""}`}
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}
