import { type ReactNode, useEffect, useRef } from "react";

interface Props {
  className: string;
  /** What it is called: the id of its heading, or the words themselves. */
  labelledBy?: string;
  label?: string;
  onClose: () => void;
  /** Closing it now would lose something, so a click beside it does nothing. */
  keep?: boolean;
  children: ReactNode;
}

/** A card over the page. Escape, the ×, or a click beside it closes it; the browser keeps the keyboard inside meanwhile. */
export function Dialog({ className, labelledBy, label, onClose, keep = false, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a click on the backdrop; from the keyboard it's Escape, which the browser handles
    <dialog
      ref={dialog}
      className={className}
      aria-labelledby={labelledBy}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget && !keep) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
