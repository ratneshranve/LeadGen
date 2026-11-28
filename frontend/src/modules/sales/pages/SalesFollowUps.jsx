import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ScheduleFollowUpModal } from "../../admin/pages/FollowUps/components/ScheduleFollowUpModal";
import { ToastNotification } from "../../admin/pages/AddLead/components/ToastNotification";
import {
  Phone,
  MessageSquare,
  Mail,
  Plus,
  Calendar,
  Loader2,
  CheckCircle2,
  CalendarClock,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { SalesPagination } from "../../../components/common/SalesPagination";
import { followupsApi } from "../../../api/followupsApi";
import { leadsApi } from "../../../api/leadsApi";
import { adaptFollowUp } from "../../../utils/followupAdapter";
import { adaptLead } from "../../../utils/leadAdapter";
import { useFollowUpActions } from "../components/useFollowUpActions";
import "./SalesPages.css";

const TABS = [
  { key: "Due", label: "Due now", match: (f) => f.dateLabel === "Overdue" || f.dateLabel === "Today" },
  { key: "Overdue", label: "Overdue", match: (f) => f.dateLabel === "Overdue" },
  { key: "Upcoming", label: "Upcoming", match: (f) => f.dateLabel === "Tomorrow" || f.dateLabel === "Upcoming" },
  { key: "Done", label: "History", match: (f) => f.status === "Completed" || f.status === "Cancelled" },
];

const BADGE_STYLES = {
  Overdue: { background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca" },
  Today: { background: "var(--brand-soft)", color: "var(--brand)", border: "1px solid var(--brand-border, transparent)" },
  Completed: { background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0" },
  Cancelled: { background: "#f4f4f5", color: "#52525b", border: "1px solid #e4e4e7" },
};

const ACCENT = { Overdue: "#dc2626", Today: "var(--brand)", Completed: "#059669", Cancelled: "#a1a1aa" };

const actionBtn = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  padding: "6px 12px",
  fontSize: "0.75rem",
  borderRadius: "8px",
  fontWeight: 600,
  cursor: "pointer",
};

export const SalesFollowUps = () => {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => (TABS.some((t) => t.key === searchParams.get("tab")) ? searchParams.get("tab") : "Due"));
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState("");
  const [isToastOpen, setIsToastOpen] = useState(false);

  const [openFollowups, setOpenFollowups] = useState([]);
  const [closedFollowups, setClosedFollowups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [myAssignedLeads, setMyAssignedLeads] = useState([]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setIsToastOpen(true);
  };

  const fetchFollowups = useCallback(() => {
    // Backend scopes these to the logged-in salesperson's own follow-ups automatically.
    return Promise.all([
      followupsApi.getAll({ status: "Pending", limit: 200, sort: "scheduledAt" }),
      followupsApi.getAll({ status: "Completed", limit: 50, sort: "-scheduledAt" }),
      followupsApi.getAll({ status: "Cancelled", limit: 50, sort: "-scheduledAt" }),
    ])
      .then(([pending, completed, cancelled]) => {
        setOpenFollowups((pending.followUps || []).map(adaptFollowUp));
        setClosedFollowups(
          [...(completed.followUps || []), ...(cancelled.followUps || [])]
            .map(adaptFollowUp)
            .sort((a, b) => (b.completedAt || b.scheduledAt) - (a.completedAt || a.scheduledAt))
        );
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    fetchFollowups();
    leadsApi.getAll({ limit: 200 }).then((data) => setMyAssignedLeads((data.leads || []).map(adaptLead))).catch(() => {});
  }, [fetchFollowups]);

  const { openComplete, openReschedule, openCancel, modals } = useFollowUpActions(() => fetchFollowups());

  const handleConfirmSchedule = (newFollowup) => {
    const lead = myAssignedLeads.find((l) => l.id === newFollowup.leadId);
    if (!lead) {
      showToast("Please select a valid assigned lead.");
      return;
    }
    const scheduledAt = new Date(`${newFollowup.date}T${newFollowup.time}`);

    followupsApi
      .create({
        leadId: lead.id,
        type: newFollowup.type,
        scheduledAt: scheduledAt.toISOString(),
        notes: newFollowup.notes,
      })
      .then(() => {
        showToast(`Follow-up scheduled for ${lead.name}`);
        setIsScheduleOpen(false);
        fetchFollowups();
      })
      .catch((err) => showToast(err.message || "Failed to schedule follow-up."));
  };

  const all = useMemo(() => [...openFollowups, ...closedFollowups], [openFollowups, closedFollowups]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, all.filter(t.match).length])), [all]);
  const filtered = useMemo(() => all.filter(TABS.find((t) => t.key === activeTab).match), [all, activeTab]);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab]);

  const paginatedFollowups = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="sales-page-container">
      <ToastNotification message={toastMessage} isOpen={isToastOpen} onClose={() => setIsToastOpen(false)} />
      {modals}

      <ScheduleFollowUpModal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        leadsList={myAssignedLeads}
        onConfirm={handleConfirmSchedule}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--text-main)", margin: 0 }}>
            Follow-up Schedule
          </h2>
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
            {openFollowups.length} open · {counts.Overdue} overdue
          </span>
        </div>

        <button
          type="button"
          className="crm-btn crm-btn-primary"
          onClick={() => setIsScheduleOpen(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            borderRadius: "9999px",
            fontWeight: 700,
            padding: "9px 18px",
            fontSize: "0.8rem",
            backgroundColor: "var(--brand)",
            color: "#ffffff",
            border: "none",
            boxShadow: "var(--shadow-sm)",
            cursor: "pointer",
          }}
        >
          <Plus size={15} /> Schedule
        </button>
      </div>

      {counts.Overdue > 0 && activeTab !== "Overdue" && (
        <button
          type="button"
          onClick={() => setActiveTab("Overdue")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 12px",
            borderRadius: "10px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            fontSize: "0.8rem",
            fontWeight: 700,
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <AlertTriangle size={15} />
          {counts.Overdue} follow-up{counts.Overdue !== 1 ? "s are" : " is"} overdue. Overdue items are escalated to your manager after 24h.
        </button>
      )}

      <div className="sales-pill-carousel" style={{ marginTop: "4px" }}>
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`sales-filter-chip ${activeTab === tab.key ? "active" : ""}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <span>{tab.label}</span>
            <span className="sales-chip-count">{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      <div className="sales-lead-cards-list">
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
            <Loader2 size={24} className="spin-icon" />
          </div>
        ) : filtered.length > 0 ? (
          paginatedFollowups.map((item) => {
            const isOpen = item.status === "Pending";
            const label = isOpen ? item.dateLabel : item.status;
            return (
              <div key={item.id} className="sales-mobile-lead-card" style={{ borderLeft: `4px solid ${ACCENT[label] || "var(--brand)"}` }}>
                <div className="lead-card-header">
                  <div className="lead-card-info">
                    <h4 className="lead-card-name">{item.leadName}</h4>
                    <span className="lead-card-company">
                      {item.company}
                      {item.leadStatus && ` · ${item.leadStatus}`}
                    </span>
                  </div>

                  <span className="mobile-badge" style={BADGE_STYLES[label] || {}}>
                    {label || "Scheduled"}
                  </span>
                </div>

                {item.notes && (
                  <p style={{ fontSize: "0.775rem", color: "var(--text-main)", fontWeight: 600, margin: "2px 0 0 0", fontStyle: "italic", background: "#ffffff", padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--line-tint)", whiteSpace: "pre-line" }}>
                    "{item.notes}"
                  </p>
                )}

                <div className="lead-card-meta-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span className="lead-card-meta-item">
                    <Calendar size={11} /> {item.date} · {item.time}
                  </span>
                  <span className="lead-card-meta-item" style={{ fontWeight: 700 }}>
                    {item.type}
                  </span>
                </div>

                <div className="lead-card-actions" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginTop: "6px" }}>
                  <div className="lead-card-action-btns" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {item.phone && (
                      <>
                        <a href={`tel:${item.phone}`} className="btn-mobile-call" title="Call" style={actionBtn}>
                          <Phone size={13} /> Call
                        </a>
                        <a
                          href={`https://wa.me/${item.phone.replace(/[^0-9]/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-mobile-wa"
                          title="WhatsApp"
                          style={actionBtn}
                        >
                          <MessageSquare size={13} /> WhatsApp
                        </a>
                      </>
                    )}
                    {item.email && (
                      <a href={`mailto:${item.email}`} className="btn-mobile-details" title="Email" style={{ ...actionBtn, padding: "6px 10px" }}>
                        <Mail size={13} />
                      </a>
                    )}
                  </div>

                  {isOpen && (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <button type="button" className="crm-btn crm-btn-secondary crm-btn-xs" title="Reschedule" onClick={() => openReschedule(item)}>
                        <CalendarClock size={13} />
                      </button>
                      <button type="button" className="crm-btn crm-btn-secondary crm-btn-xs" title="Cancel follow-up" onClick={() => openCancel(item)}>
                        <XCircle size={13} />
                      </button>
                      <button type="button" className="crm-btn crm-btn-primary crm-btn-xs" onClick={() => openComplete(item)} style={{ fontWeight: 700 }}>
                        <CheckCircle2 size={13} /> Done
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div
            style={{
              background: "var(--surface-gradient)",
              borderRadius: "16px",
              padding: "40px 20px",
              textAlign: "center",
              border: "1.5px dashed var(--line-tint-strong)",
            }}
          >
            <p style={{ fontWeight: 800, color: "var(--text-main)", margin: "0 0 4px 0" }}>No follow-ups found</p>
            <span style={{ fontSize: "0.775rem", color: "var(--text-subtle)", fontWeight: 600 }}>
              {activeTab === "Done" ? "Completed and cancelled follow-ups will show up here." : "All clear! You have no tasks in this tab."}
            </span>
          </div>
        )}
      </div>

      <SalesPagination currentPage={currentPage} setCurrentPage={setCurrentPage} pageSize={pageSize} totalItems={filtered.length} />
    </div>
  );
};
