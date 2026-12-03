import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { soundFx } from '../../game/SoundFx';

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

export function useModalFocusTrap(
  dialogRef: RefObject<HTMLElement | null>,
  active: boolean,
  options?: { onClose?: () => void; closeOnEscape?: boolean },
): void {
  const onCloseRef = useRef(options?.onClose);
  const closeOnEscapeRef = useRef(options?.closeOnEscape ?? true);
  onCloseRef.current = options?.onClose;
  closeOnEscapeRef.current = options?.closeOnEscape ?? true;

  useEffect(() => {
    if (!active) return;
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

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== dialog) return;

      if (e.key === 'Escape') {
        if (!closeOnEscapeRef.current || !onCloseRef.current) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        soundFx.playUiBack();
        onCloseRef.current();
        return;
      }

      if (e.key !== 'Tab') return;
      const items = getFocusableElements(dialog);
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;

      if (!activeEl || !dialog.contains(activeEl)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }
      if (e.shiftKey && activeEl === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown, { capture: true });
      const stackIdx = openModalStack.lastIndexOf(dialog);
      if (stackIdx !== -1) {
        openModalStack.splice(stackIdx, 1);
      }
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [dialogRef, active]);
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
  useModalFocusTrap(dialogRef, true, { onClose, closeOnEscape });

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
