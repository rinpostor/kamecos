"use client";

import type { ComponentProps, MouseEvent } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

type SubmitButtonProps = Omit<ComponentProps<typeof Button>, "type"> & {
  pendingLabel?: string;
  confirmMessage?: string;
};

export function SubmitButton({
  children,
  pendingLabel = "Menyimpan...",
  confirmMessage,
  onClick,
  disabled,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event);
    if (!event.defaultPrevented && confirmMessage && !window.confirm(confirmMessage)) {
      event.preventDefault();
    }
  }

  return (
    <Button type="submit" disabled={pending || disabled} onClick={handleClick} {...props}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
