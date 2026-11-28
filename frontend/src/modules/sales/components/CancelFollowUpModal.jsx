import React, { useEffect, useState } from "react";
import { Loader2, XCircle } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { followupsApi } from "../../../api/followupsApi";

export const CancelFollowUpModal = ({ isOpen, onClose, followup, onDone }) => {
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReason("");
      setError("");
    }
  }, [isOpen]);

  if (!followup) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setError("");
    try {
      const cancelled = await followupsApi.cancel(followup.id, reason.trim());
      onDone(cancelled);
    } catch (err) {
      setError(err.message || "Couldn't cancel. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cancel follow-up" maxWidth="440px">
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-main)" }}>
          Cancel the {followup.type.toLowerCase()} with <strong>{followup.leadName}</strong> on {followup.date} · {followup.time}?
        </p>
        <div className="form-group">
          <label className="form-label">Reason (optional)</label>
          <input
            type="text"
            className="crm-input"
            placeholder="e.g. Client asked to reconnect next quarter"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        {error && (
          <div style={{ fontSize: "0.8rem", color: "#b91c1c", background: "#fef2f2", padding: "8px 10px", borderRadius: 8 }}>{error}</div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button type="button" className="crm-btn crm-btn-secondary" onClick={onClose} disabled={isSaving}>
            Keep it
          </button>
          <button type="submit" className="crm-btn crm-btn-primary" disabled={isSaving} style={{ fontWeight: 700, background: "#dc2626", borderColor: "#dc2626" }}>
            {isSaving ? <Loader2 size={16} className="spin-icon" /> : <XCircle size={16} />} Cancel follow-up
          </button>
        </div>
      </form>
    </Modal>
  );
};
