import React, { useState, useEffect, useCallback } from "react";
import {
  Phone,
  MessageSquare,
  Mail,
  Calendar,
  FileText,
  MapPin,
  UserCheck,
  Sparkles,
  Loader2,
  Check,
  RefreshCw,
  CheckCircle2,
  CalendarClock,
  History,
} from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { ToastNotification } from "../../admin/pages/AddLead/components/ToastNotification";
import { leadsApi } from "../../../api/leadsApi";
import { followupsApi } from "../../../api/followupsApi";
import { adaptFollowUp } from "../../../utils/followupAdapter";
import { useFollowUpActions } from "../components/useFollowUpActions";
import { LEAD_STATUSES } from "../components/followupDates";

const INTERACTION_CHANNELS = [
  { value: "note", label: "Note" },
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting" },
];

const timeAgo = (date) => {
  const mins = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
};

// refreshKey: bump it from the parent (e.g. after scheduling a follow-up from here) to
// reload this lead's follow-ups and activity.
export const SalesLeadDrawer = ({ lead, isOpen, onClose, onScheduleFollowUp, refreshKey = 0 }) => {
  const [noteText, setNoteText] = useState("");
  const [noteChannel, setNoteChannel] = useState("note");
  const [feedback, setFeedback] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [isToastOpen, setIsToastOpen] = useState(false);

  // AI Assistant state (SOP section 29: AI suggests -> rep reviews -> rep sends)
  const [aiDraft, setAiDraft] = useState("");
  const [isDrafting, setIsDrafting] = useState(false);
  const [aiError, setAiError] = useState("");

  const [status, setStatus] = useState("New");
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [leadFollowups, setLeadFollowups] = useState([]);
  const [activities, setActivities] = useState([]);

  const leadId = lead?.id;

  const loadDetails = useCallback(() => {
    if (!lead) return;
    followupsApi
      .getForLead(leadId)
      .then((data) => setLeadFollowups((Array.isArray(data) ? data : []).map((f) => adaptFollowUp({ ...f, leadId: { _id: leadId, name: lead.name, company: lead.company, phone: lead.phone, email: lead.email, status } }))))
      .catch(() => setLeadFollowups([]));
    leadsApi
      .getActivities(leadId, { limit: 8 })
      .then((data) => setActivities(data.activities || []))
      .catch(() => setActivities([]));
  }, [lead, status]);

  useEffect(() => {
    if (!isOpen || !lead) return;
    setStatus(lead.status || "New");
    setFeedback("");
    setNoteText("");
    setAiDraft("");
    setAiError("");
  }, [isOpen, lead]);

  useEffect(() => {
    if (isOpen) loadDetails();
  }, [isOpen, loadDetails, refreshKey]);

  const { openComplete, openReschedule, modals } = useFollowUpActions((result) => {
    if (result?.updatedLead?.status) setStatus(result.updatedLead.status);
    loadDetails();
  });

  if (!lead || !isOpen) return null;

  const isClosed = status === "Converted" || status === "Lost";
  const pendingFollowups = leadFollowups.filter((f) => f.status === "Pending").sort((a, b) => a.scheduledAt - b.scheduledAt);
  const pastFollowups = leadFollowups.filter((f) => f.status !== "Pending").slice(0, 3);

  const handleStatusChange = (e) => {
    const next = e.target.value;
    const previous = status;
    setStatus(next);
    setIsSavingStatus(true);
    leadsApi
      .update(lead.id, { status: next })
      .then(() => {
        setFeedback(`Status updated to ${next}.`);
        loadDetails();
      })
      .catch((err) => {
        setStatus(previous);
        setFeedback(err.message || "Failed to update status.");
      })
      .finally(() => setIsSavingStatus(false));
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setIsToastOpen(true);
  };

  const handleAddNote = (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setIsSavingNote(true);
    leadsApi
      .addInteraction(lead.id, { channel: noteChannel, note: noteText.trim() })
      .then(() => {
        showToast(`Note added for ${lead.name}`);
        setFeedback("Saved to the lead's history.");
        setNoteText("");
        loadDetails();
      })
      .catch((err) => setFeedback(err.message || "Failed to add note."))
      .finally(() => setIsSavingNote(false));
  };

  const handleGenerateDraft = () => {
    setIsDrafting(true);
    setAiError("");
    leadsApi
      .generateAiDraft(lead.id)
      .then((data) => setAiDraft(data.draft))
      .catch((err) => setAiError(err.message || "AI drafting is unavailable right now."))
      .finally(() => setIsDrafting(false));
  };

  const handleApproveAndSend = () => {
    if (!aiDraft.trim()) return;
    setIsSavingNote(true);
    leadsApi
      .addInteraction(lead.id, { channel: "ai_draft_approved", note: aiDraft.trim() })
      .then(() => {
        showToast("Reply approved and logged as an interaction.");
        setFeedback("Reply approved and logged as an interaction.");
        setAiDraft("");
        loadDetails();
      })
      .catch((err) => setFeedback(err.message || "Failed to save the approved reply."))
      .finally(() => setIsSavingNote(false));
  };

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title={`Lead Details — ${lead.name}`}>
      <ToastNotification message={toastMessage} isOpen={isToastOpen} onClose={() => setIsToastOpen(false)} />

      <div className="lead-drawer-container" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {/* Drawer Header Banner */}
        <div className="drawer-header-summary" style={{ paddingBottom: "10px" }}>
          <div className="avatar-circle-lg">
            {lead.name ? lead.name.split(" ").map((n) => n[0]).join("") : "LD"}
          </div>
          <div className="drawer-title-group">
            <h3 className="drawer-lead-name" style={{ fontSize: "1.1rem", fontWeight: 800 }}>{lead.name}</h3>
            <span className="drawer-company">{lead.company || "Direct Prospect"}</span>
            <div className="drawer-badge-flex" style={{ marginTop: "4px" }}>
              <span className={`badge badge-${status.toLowerCase().replace(/[^a-z]/g, "")}`}>
                {status}
              </span>
              <span className="source-tag">{lead.source || "Unknown"}</span>
              {lead.score !== null && lead.score !== undefined && (
                <span className="type-badge-sm" title={`${lead.priority || ""} priority`}>
                  Score: {lead.score}/100
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="drawer-quick-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <a href={`tel:${lead.phone}`} className="crm-btn crm-btn-secondary crm-btn-xs">
            <Phone size={14} className="text-emerald" /> Call
          </a>
          <a href={`https://wa.me/${lead.phone ? lead.phone.replace(/[^0-9]/g, "") : ""}`} target="_blank" rel="noreferrer" className="crm-btn crm-btn-secondary crm-btn-xs">
            <MessageSquare size={14} className="text-whatsapp" /> WhatsApp
          </a>
          <a href={`mailto:${lead.email}`} className="crm-btn crm-btn-secondary crm-btn-xs">
            <Mail size={14} className="text-indigo" /> Email
          </a>
        </div>

        {/* Details Grid */}
        <div className="drawer-details-grid" style={{ padding: "10px 12px", gap: "10px" }}>
          <div className="detail-item">
            <span className="lbl"><Phone size={12} /> Phone</span>
            <strong>{lead.phone || "N/A"}</strong>
          </div>
          <div className="detail-item">
            <span className="lbl"><Mail size={12} /> Email</span>
            <strong>{lead.email || "N/A"}</strong>
          </div>
          <div className="detail-item">
            <span className="lbl"><MapPin size={12} /> Company</span>
            <strong>{lead.company || "N/A"}</strong>
          </div>
          <div className="detail-item">
            <span className="lbl"><UserCheck size={12} /> Assigned To</span>
            <strong>{lead.salesperson || "Unassigned"}</strong>
          </div>
        </div>

        {/* Lead status */}
        <div className="drawer-notes-section" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
          <h4 className="section-subtitle" style={{ fontSize: "0.85rem", fontWeight: 700, margin: 0 }}>Lead status</h4>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {isSavingStatus && <Loader2 size={13} className="spin-icon" />}
            <select className="crm-input select-input" value={status} onChange={handleStatusChange} disabled={isSavingStatus} style={{ width: "auto", minWidth: "150px", height: "34px", fontWeight: 700 }}>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Follow-ups for this lead */}
        <div className="drawer-notes-section" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h4 className="section-subtitle" style={{ fontSize: "0.85rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
              <Calendar size={15} /> Follow-ups
            </h4>
            {onScheduleFollowUp && !isClosed && (
              <button type="button" className="crm-btn crm-btn-secondary crm-btn-xs" onClick={() => onScheduleFollowUp({ ...lead, status })}>
                + Schedule
              </button>
            )}
          </div>

          {pendingFollowups.length === 0 && (
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {isClosed ? "Lead is closed." : "No follow-up scheduled. Every open lead should have a next step."}
            </span>
          )}
          {pendingFollowups.map((f) => (
            <div
              key={f.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                padding: "8px 10px",
                borderRadius: "8px",
                background: "#ffffff",
                border: `1px solid ${f.dateLabel === "Overdue" ? "#fecaca" : "var(--line-tint)"}`,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "0.8rem", fontWeight: 700, color: f.dateLabel === "Overdue" ? "#b91c1c" : "var(--text-main)" }}>
                  {f.type} · {f.date} {f.time} {f.dateLabel === "Overdue" && "(overdue)"}
                </div>
                {f.notes && <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.notes}</div>}
              </div>
              <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                <button type="button" className="crm-btn crm-btn-secondary crm-btn-xs" title="Reschedule" onClick={() => openReschedule(f)}>
                  <CalendarClock size={12} />
                </button>
                <button type="button" className="crm-btn crm-btn-primary crm-btn-xs" onClick={() => openComplete(f)}>
                  <CheckCircle2 size={12} /> Done
                </button>
              </div>
            </div>
          ))}
          {pastFollowups.map((f) => (
            <div key={f.id} style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              <strong style={{ color: f.status === "Completed" ? "#047857" : "#71717a" }}>{f.status}</strong> · {f.type} · {f.date}
              {f.notes && ` — ${f.notes.split("\n").filter(Boolean).pop()}`}
            </div>
          ))}
        </div>

        {/* AI Assistant Section (SOP section 28-30) */}
        <div className="drawer-notes-section" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <h4 className="section-subtitle" style={{ fontSize: "0.85rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
            <Sparkles size={15} color="#9333ea" /> AI Response Assistant
          </h4>

          {!aiDraft && !isDrafting && (
            <button
              type="button"
              className="crm-btn crm-btn-secondary crm-btn-xs"
              onClick={handleGenerateDraft}
              style={{ alignSelf: "flex-start" }}
            >
              <Sparkles size={13} /> Generate AI Draft
            </button>
          )}

          {isDrafting && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              <Loader2 size={14} className="spin-icon" /> Drafting a reply based on this lead's requirement...
            </div>
          )}

          {aiError && (
            <div style={{ fontSize: "0.8rem", color: "#b91c1c", background: "#fef2f2", padding: "8px 10px", borderRadius: 8 }}>
              {aiError} You can still write a reply manually below.
            </div>
          )}

          {aiDraft && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <textarea
                className="crm-input note-textarea"
                value={aiDraft}
                onChange={(e) => setAiDraft(e.target.value)}
                rows={5}
                style={{ fontSize: "0.825rem", padding: "8px 10px", background: "#faf5ff", borderColor: "#e9d5ff" }}
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button type="button" className="crm-btn crm-btn-secondary crm-btn-xs" onClick={handleGenerateDraft} disabled={isDrafting}>
                  <RefreshCw size={12} /> Regenerate
                </button>
                <button type="button" className="crm-btn crm-btn-primary crm-btn-xs" onClick={handleApproveAndSend} disabled={isSavingNote}>
                  <Check size={12} /> Approve & Log as Sent
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Notes Section */}
        <div className="drawer-notes-section" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <h4 className="section-subtitle" style={{ fontSize: "0.85rem", fontWeight: 700, margin: 0 }}>
            <FileText size={15} /> Notes & Discussion
          </h4>

          <form onSubmit={handleAddNote} className="note-input-form">
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
              {INTERACTION_CHANNELS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setNoteChannel(c.value)}
                  className={`sales-filter-chip ${noteChannel === c.value ? "active" : ""}`}
                  style={{ padding: "4px 10px", fontSize: "0.725rem" }}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <textarea
              className="crm-input note-textarea"
              placeholder={noteChannel === "note" ? "Add a new note..." : `Summary of this ${INTERACTION_CHANNELS.find((c) => c.value === noteChannel).label.toLowerCase()}...`}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={2}
              style={{ fontSize: "0.825rem", padding: "8px 10px" }}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "6px" }}>
              <button type="submit" className="crm-btn crm-btn-primary crm-btn-xs" disabled={isSavingNote}>
                {isSavingNote ? <Loader2 size={12} className="spin-icon" /> : noteChannel === "note" ? "Add Note" : "Log Interaction"}
              </button>
            </div>
          </form>
          {feedback && <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>{feedback}</span>}
        </div>

        {/* Recent activity */}
        {activities.length > 0 && (
          <div className="drawer-notes-section" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <h4 className="section-subtitle" style={{ fontSize: "0.85rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
              <History size={15} /> Your recent activity
            </h4>
            {activities.map((a) => (
              <div key={a._id} style={{ display: "flex", justifyContent: "space-between", gap: "10px", fontSize: "0.75rem" }}>
                <span style={{ color: "var(--text-main)" }}>
                  <strong>{a.title}</strong>
                  {a.description && <span style={{ color: "var(--text-muted)" }}> — {a.description}</span>}
                </span>
                <span style={{ color: "var(--text-faint)", whiteSpace: "nowrap" }}>{timeAgo(a.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
    {modals}
    </>
  );
};
