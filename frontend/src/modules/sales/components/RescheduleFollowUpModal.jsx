import React, { useEffect, useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { followupsApi } from "../../../api/followupsApi";
import { addDays, toLocalDateStr, QUICK_DATES, FOLLOWUP_TYPES } from "./followupDates";

export const RescheduleFollowUpModal = ({ isOpen, onClose, followup, onDone }) => {
  const [form, setForm] = useState({ type: "Call", date: "", time: "", notes: "" });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen || !followup) return;
    setForm({ type: followup.type, date: followup.dateStr, time: followup.time, notes: followup.notes || "" });
    setError("");
  }, [isOpen, followup]);

  if (!followup) return null;

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.date || !form.time) {
      setError("Date and time are required.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      const updated = await followupsApi.update(followup.id, {
        type: form.type,
        scheduledAt: new Date(`${form.date}T${form.time}`).toISOString(),
        notes: form.notes,
      });
      onDone(updated);
    } catch (err) {
      setError(err.message || "Couldn't reschedule. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Reschedule — ${followup.leadName}`} maxWidth="480px">
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          {QUICK_DATES.map((q) => {
            const value = toLocalDateStr(addDays(q.days));
            const active = form.date === value;
            return (
              <button
                key={q.label}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, date: value }))}
                style={{
                  padding: "6px 12px",
                  borderRadius: "9999px",
                  fontSize: "0.775rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  border: `1px solid ${active ? "var(--brand)" : "var(--line-tint-strong, #cbd5e1)"}`,
                  background: active ? "var(--brand)" : "#ffffff",
                  color: active ? "#ffffff" : "var(--text-main)",
                }}
              >
                {q.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
          <div className="form-group">
            <label className="form-label">Type</label>
            <select className="crm-input select-input" value={form.type} onChange={set("type")}>
              {FOLLOWUP_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Date</label>
            <input type="date" className="crm-input" value={form.date} min={toLocalDateStr(new Date())} onChange={set("date")} />
          </div>
          <div className="form-group">
            <label className="form-label">Time</label>
            <input type="time" className="crm-input" value={form.time} onChange={set("time")} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Agenda / notes</label>
          <textarea className="crm-input crm-textarea" rows={2} value={form.notes} onChange={set("notes")} />
        </div>

        {error && (
          <div style={{ fontSize: "0.8rem", color: "#b91c1c", background: "#fef2f2", padding: "8px 10px", borderRadius: 8 }}>{error}</div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button type="button" className="crm-btn crm-btn-secondary" onClick={onClose} disabled={isSaving}>
            Back
          </button>
          <button type="submit" className="crm-btn crm-btn-primary" disabled={isSaving} style={{ fontWeight: 700 }}>
            {isSaving ? <Loader2 size={16} className="spin-icon" /> : <CalendarClock size={16} />} Save
          </button>
        </div>
      </form>
    </Modal>
  );
};
