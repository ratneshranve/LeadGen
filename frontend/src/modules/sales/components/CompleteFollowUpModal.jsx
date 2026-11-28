import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { followupsApi } from "../../../api/followupsApi";
import { leadsApi } from "../../../api/leadsApi";
import {
  addDays,
  toLocalDateStr,
  QUICK_DATES,
  FOLLOWUP_TYPES,
  LEAD_STATUSES,
  isClosedStatus,
} from "./followupDates";

// What happened on the call/meeting. Each outcome suggests the lead's next status and
// whether (and when) to chase again; the rep can override all of it before saving.
const OUTCOMES = [
  { label: "Interested", status: "Interested", nextInDays: 2 },
  { label: "Needs more time", status: "Follow-up", nextInDays: 3 },
  { label: "No answer", status: null, nextInDays: 1 },
  { label: "Not interested", status: "Lost", nextInDays: null },
  { label: "Deal closed", status: "Converted", nextInDays: null },
];

const chipStyle = (active) => ({
  padding: "6px 12px",
  borderRadius: "9999px",
  fontSize: "0.775rem",
  fontWeight: 700,
  cursor: "pointer",
  border: `1px solid ${active ? "var(--brand)" : "var(--line-tint-strong, #cbd5e1)"}`,
  background: active ? "var(--brand)" : "#ffffff",
  color: active ? "#ffffff" : "var(--text-main)",
});

export const CompleteFollowUpModal = ({ isOpen, onClose, followup, onDone }) => {
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState("");
  const [leadStatus, setLeadStatus] = useState("");
  const [scheduleNext, setScheduleNext] = useState(true);
  const [next, setNext] = useState({ type: "Call", date: "", time: "11:00", notes: "" });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  // Results of steps that already succeeded, so a retry after a partial failure doesn't
  // re-complete the follow-up (the backend rejects that) or double-book the next one.
  const doneRef = useRef({});

  useEffect(() => {
    if (!isOpen || !followup) return;
    doneRef.current = {};
    setOutcome("");
    setNotes("");
    setLeadStatus(followup.leadStatus || "");
    setScheduleNext(true);
    setNext({ type: followup.type || "Call", date: toLocalDateStr(addDays(1)), time: followup.time || "11:00", notes: "" });
    setError("");
  }, [isOpen, followup]);

  if (!followup) return null;

  const pickOutcome = (o) => {
    setOutcome(o.label);
    if (o.status) setLeadStatus(o.status);
    setScheduleNext(o.nextInDays !== null);
    if (o.nextInDays) setNext((prev) => ({ ...prev, date: toLocalDateStr(addDays(o.nextInDays)) }));
  };

  const closingLead = isClosedStatus(leadStatus);
  const willScheduleNext = scheduleNext && !closingLead;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!outcome && !notes.trim()) {
      setError("Pick an outcome or write a short note about what happened.");
      return;
    }
    if (willScheduleNext && (!next.date || !next.time)) {
      setError("Choose a date and time for the next follow-up.");
      return;
    }

    setIsSaving(true);
    setError("");
    const done = doneRef.current;
    try {
      if (!done.completed) {
        done.completed = await followupsApi.complete(followup.id, { outcome, notes: notes.trim() });
      }

      if (!done.updatedLead && leadStatus && leadStatus !== followup.leadStatus) {
        const payload = { status: leadStatus };
        if (leadStatus === "Lost") payload.lossReason = [outcome, notes.trim()].filter(Boolean).join(" - ");
        done.updatedLead = await leadsApi.update(followup.leadId, payload);
      }

      if (!done.created && willScheduleNext) {
        done.created = await followupsApi.create({
          leadId: followup.leadId,
          type: next.type,
          scheduledAt: new Date(`${next.date}T${next.time}`).toISOString(),
          notes: next.notes.trim(),
        });
      }

      onDone({ completed: done.completed, created: done.created || null, updatedLead: done.updatedLead || null });
    } catch (err) {
      const prefix = done.completed ? "Follow-up was completed, but the next step failed: " : "";
      setError(prefix + (err.message || "Couldn't save. Please try again."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Complete follow-up — ${followup.leadName}`} maxWidth="520px">
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
          {followup.type} scheduled {followup.date} · {followup.time}
          {followup.notes && (
            <div style={{ marginTop: "4px", fontStyle: "italic", whiteSpace: "pre-line" }}>"{followup.notes}"</div>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">What happened?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {OUTCOMES.map((o) => (
              <button key={o.label} type="button" style={chipStyle(outcome === o.label)} onClick={() => pickOutcome(o)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Notes</label>
          <textarea
            className="crm-input crm-textarea"
            rows={3}
            placeholder="Key points from the conversation, requirements, objections..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Lead status</label>
          <select className="crm-input select-input" value={leadStatus} onChange={(e) => setLeadStatus(e.target.value)}>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
                {s === followup.leadStatus ? " (current)" : ""}
              </option>
            ))}
          </select>
          {closingLead && (
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px", display: "block" }}>
              Marking the lead {leadStatus} closes any other open follow-ups for it.
            </span>
          )}
        </div>

        {!closingLead && (
          <div
            style={{
              border: "1px solid var(--line-tint)",
              borderRadius: "10px",
              padding: "10px 12px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "0.825rem", cursor: "pointer" }}>
              <input type="checkbox" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} />
              Schedule the next follow-up
            </label>

            {scheduleNext && (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {QUICK_DATES.map((q) => {
                    const value = toLocalDateStr(addDays(q.days));
                    return (
                      <button
                        key={q.label}
                        type="button"
                        style={chipStyle(next.date === value)}
                        onClick={() => setNext((prev) => ({ ...prev, date: value }))}
                      >
                        {q.label}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                  <select className="crm-input select-input" value={next.type} onChange={(e) => setNext((p) => ({ ...p, type: e.target.value }))}>
                    {FOLLOWUP_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    className="crm-input"
                    value={next.date}
                    min={toLocalDateStr(new Date())}
                    onChange={(e) => setNext((p) => ({ ...p, date: e.target.value }))}
                  />
                  <input type="time" className="crm-input" value={next.time} onChange={(e) => setNext((p) => ({ ...p, time: e.target.value }))} />
                </div>
                <input
                  type="text"
                  className="crm-input"
                  placeholder="Agenda for next time (optional)"
                  value={next.notes}
                  onChange={(e) => setNext((p) => ({ ...p, notes: e.target.value }))}
                />
              </>
            )}
          </div>
        )}

        {error && (
          <div style={{ fontSize: "0.8rem", color: "#b91c1c", background: "#fef2f2", padding: "8px 10px", borderRadius: 8 }}>{error}</div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button type="button" className="crm-btn crm-btn-secondary" onClick={onClose} disabled={isSaving}>
            Back
          </button>
          <button type="submit" className="crm-btn crm-btn-primary" disabled={isSaving} style={{ fontWeight: 700 }}>
            {isSaving ? <Loader2 size={16} className="spin-icon" /> : <CheckCircle2 size={16} />}
            {willScheduleNext ? " Complete & schedule next" : " Complete"}
          </button>
        </div>
      </form>
    </Modal>
  );
};
