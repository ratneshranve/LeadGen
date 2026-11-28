import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import "./ToastNotification.css";

const AUTO_HIDE_MS = 3500;

// Messages that read as failures get the error style unless `type` says otherwise.
const looksLikeError = (msg) => /fail|error|couldn.t|unable|invalid|denied|please select/i.test(msg || "");

// Bottom toast that auto-hides. Rendered through a portal so it positions correctly even
// when opened from inside a (transformed) modal.
export const ToastNotification = ({ message, isOpen, onClose, type }) => {
  // Callers pass inline onClose arrows; keep the latest without restarting the timer.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = setTimeout(() => onCloseRef.current?.(), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [isOpen, message]);

  const variant = type || (looksLikeError(message) ? "error" : "success");
  const Icon = variant === "error" ? AlertCircle : CheckCircle2;

  return createPortal(
    <div className="lg-toast-wrap" aria-live="polite">
      <AnimatePresence>
        {isOpen && message && (
          <motion.div
            key={message}
            role="status"
            className={`lg-toast lg-toast--${variant}`}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: "spring", stiffness: 480, damping: 36 }}
          >
            <Icon size={16} className="lg-toast-icon" />
            <span>{message}</span>
            <button type="button" className="lg-toast-close" aria-label="Dismiss" onClick={() => onCloseRef.current?.()}>
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
};
