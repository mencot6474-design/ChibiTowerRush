import { useEffect, useRef, type ReactNode } from 'react';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el.getClientRects().length > 0,
  );
}

const openModalStack: HTMLElement[] = [];

export function hasOpenModalDialog(): boolean {
  return openModalStack.length > 0;
}

interface ModalBackdropProps {
  onClose: () => void;
  closeOnEscape?: boolean;
  zClass?: string;
  blurClass?: string;
  backdropClass?: string;
  paddingClass?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  dialogId: string;
  dialogClassName: string;
  children: ReactNode;
}

export function ModalBackdrop({
  onClose,
  closeOnEscape = true,
  zClass = 'z-40',
  blurClass = '',
  backdropClass = 'bg-black/80',
  paddingClass = 'p-3',
  ariaLabel,
  ariaLabelledBy,
  dialogId,
  dialogClassName,
  children,
}: ModalBackdropProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);
  onCloseRef.current = onClose;
  closeOnEscapeRef.current = closeOnEscape;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    openModalStack.push(dialog);
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = getFocusableElements(dialog);
    if (focusables.length > 0) {
      focusables[0].focus({ preventScroll: true });
    } else {
      dialog.focus({ preventScroll: true });
    }

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openModalStack[openModalStack.length - 1] !== dialog) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (closeOnEscapeRef.current) {
        onCloseRef.current();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = getFocusableElements(dialog);
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (!active || !dialog.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', handleEscape, { capture: true });
    dialog.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleEscape, { capture: true });
      dialog.removeEventListener('keydown', handleKeyDown);
      const stackIdx = openModalStack.lastIndexOf(dialog);
      if (stackIdx !== -1) {
        openModalStack.splice(stackIdx, 1);
      }
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div
      className={`pointer-events-auto overscroll-contain absolute inset-0 ${zClass} flex items-center justify-center ${backdropClass} ${paddingClass} ${blurClass}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabelledBy ? undefined : ariaLabel}
        aria-labelledby={ariaLabelledBy}
        data-modal-dialog={dialogId}
        className={`${dialogClassName} overscroll-contain outline-none`}
      >
        {children}
      </div>
    </div>
  );
}
