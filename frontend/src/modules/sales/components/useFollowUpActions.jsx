import React, { useState } from "react";
import { CompleteFollowUpModal } from "./CompleteFollowUpModal";
import { RescheduleFollowUpModal } from "./RescheduleFollowUpModal";
import { CancelFollowUpModal } from "./CancelFollowUpModal";

// Shared Done / Reschedule / Cancel flow for a salesperson's follow-ups. `onChanged`
// runs after any successful action so the page can refetch.
export const useFollowUpActions = (onChanged) => {
  const [active, setActive] = useState({ kind: null, followup: null });

  const open = (kind) => (followup) => setActive({ kind, followup });
  const close = () => setActive((prev) => ({ ...prev, kind: null }));
  const finish = (result) => {
    close();
    onChanged?.(result);
  };

  const modals = (
    <>
      <CompleteFollowUpModal isOpen={active.kind === "complete"} onClose={close} followup={active.followup} onDone={finish} />
      <RescheduleFollowUpModal isOpen={active.kind === "reschedule"} onClose={close} followup={active.followup} onDone={finish} />
      <CancelFollowUpModal isOpen={active.kind === "cancel"} onClose={close} followup={active.followup} onDone={finish} />
    </>
  );

  return {
    openComplete: open("complete"),
    openReschedule: open("reschedule"),
    openCancel: open("cancel"),
    modals,
  };
};
