import React, { useState } from "react";
import { CompleteFollowUpModal } from "./CompleteFollowUpModal";
import { RescheduleFollowUpModal } from "./RescheduleFollowUpModal";
import { CancelFollowUpModal } from "./CancelFollowUpModal";
import { ToastNotification } from "../../admin/pages/AddLead/components/ToastNotification";

const successMessage = (kind, followup, result) => {
  const name = followup?.leadName || "lead";
  if (kind === "complete") {
    return result?.created
      ? `Done. Next follow-up with ${name} booked for ${new Date(result.created.scheduledAt).toLocaleDateString("en-US", { month: "short", day: "2-digit" })}.`
      : `Follow-up with ${name} completed.`;
  }
  if (kind === "reschedule") return `Follow-up with ${name} rescheduled.`;
  return `Follow-up with ${name} cancelled.`;
};

// Shared Done / Reschedule / Cancel flow for a salesperson's follow-ups. `onChanged`
// runs after any successful action so the page can refetch.
export const useFollowUpActions = (onChanged) => {
  const [active, setActive] = useState({ kind: null, followup: null });
  const [toast, setToast] = useState({ open: false, message: "" });

  const open = (kind) => (followup) => setActive({ kind, followup });
  const close = () => setActive((prev) => ({ ...prev, kind: null }));
  const finish = (result) => {
    setToast({ open: true, message: successMessage(active.kind, active.followup, result) });
    close();
    onChanged?.(result);
  };

  const modals = (
    <>
      <CompleteFollowUpModal isOpen={active.kind === "complete"} onClose={close} followup={active.followup} onDone={finish} />
      <RescheduleFollowUpModal isOpen={active.kind === "reschedule"} onClose={close} followup={active.followup} onDone={finish} />
      <CancelFollowUpModal isOpen={active.kind === "cancel"} onClose={close} followup={active.followup} onDone={finish} />
      <ToastNotification
        message={toast.message}
        isOpen={toast.open}
        type="success"
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </>
  );

  return {
    openComplete: open("complete"),
    openReschedule: open("reschedule"),
    openCancel: open("cancel"),
    modals,
  };
};
