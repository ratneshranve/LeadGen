import React, { useState, useEffect, useCallback } from "react";
import { SalesLeadDrawer } from "./SalesLeadDrawer";
import { Modal } from "../../../components/ui/Modal";
import { ScheduleFollowUpModal } from "../../admin/pages/FollowUps/components/ScheduleFollowUpModal";
import {
  Phone,
  MessageSquare,
  ArrowRightLeft,
  Clock,
  Edit3,
  Check,
  Loader2,
} from "lucide-react";
import { SalesPagination } from "../../../components/common/SalesPagination";
import { leadsApi } from "../../../api/leadsApi";
import { followupsApi } from "../../../api/followupsApi";
import { adaptLead } from "../../../utils/leadAdapter";
import "./SalesPages.css";

// Stage Definitions with Labels, Keys, and Theme Colors
export const PIPELINE_STAGES = [
  { key: "New", label: "New", color: "var(--brand)", bg: "var(--brand-soft)" },
  { key: "Contacted", label: "Contacted", color: "#8b5cf6", bg: "#f5f3ff" },
  { key: "Follow-up", label: "Follow-up", color: "#d97706", bg: "#fff9e6" },
  { key: "Interested", label: "Interested", color: "#059669", bg: "#ecfdf5" },
  { key: "Converted", label: "Converted", color: "#10b981", bg: "#ecfdf5" },
  { key: "Lost", label: "Lost", color: "#dc2626", bg: "#fef2f2" },
];

export const SalesPipeline = () => {
  const [activeStage, setActiveStage] = useState("New");
  const [selectedLead, setSelectedLead] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Update Pipeline Stage Modal state
  const [updatingLead, setUpdatingLead] = useState(null);
  const [targetStage, setTargetStage] = useState("");
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [pipelineLeads, setPipelineLeads] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [stageError, setStageError] = useState("");

  const [scheduleLead, setScheduleLead] = useState(null);
  const [drawerRefreshKey, setDrawerRefreshKey] = useState(0);

  const fetchLeads = useCallback(() => {
    setIsLoading(true);
    // Auto-scoped to the logged-in salesperson's own leads.
    return leadsApi
      .getAll({ limit: 200 })
      .then((data) => setPipelineLeads((data.leads || []).map(adaptLead)))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const handleOpenLead = (lead) => {
    setSelectedLead(lead);
    setIsDrawerOpen(true);
  };

  const handleMoveStage = (leadId, newStage) => {
    setIsSaving(true);
    setStageError("");
    leadsApi
      .update(leadId, { status: newStage })
      .then((updated) => {
        // Use the server copy: closing a lead also clears its next follow-up date.
        setPipelineLeads((prev) => prev.map((item) => (item.id === leadId ? { ...adaptLead(updated), stage: newStage } : item)));
      })
      .catch((err) => setStageError(err.message || "Couldn't move the lead. Please try again."))
      .finally(() => setIsSaving(false));
  };

  const handleConfirmSchedule = (newFollowup) => {
    followupsApi
      .create({
        leadId: newFollowup.leadId,
        type: newFollowup.type,
        scheduledAt: new Date(`${newFollowup.date}T${newFollowup.time}`).toISOString(),
        notes: newFollowup.notes,
      })
      .then(() => {
        setScheduleLead(null);
        setDrawerRefreshKey((k) => k + 1);
      })
      .catch((err) => setStageError(err.message || "Failed to schedule follow-up."));
  };

  const handleOpenUpdateModal = (lead) => {
    setUpdatingLead(lead);
    setTargetStage(lead.stage || lead.status || "New");
    setIsUpdateModalOpen(true);
  };

  const handleApplyStage = () => {
    if (!updatingLead || !targetStage) return;
    handleMoveStage(updatingLead.id, targetStage);
    setIsUpdateModalOpen(false);
    setUpdatingLead(null);
  };

  const scopedLeads = pipelineLeads;

  const currentStageLeads = scopedLeads.filter(
    (l) => (l.stage || l.status || "New") === activeStage
  );

  // Pagination for Prospects (Fixed 10 items per page)
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [activeStage]);

  const paginatedStageLeads = currentStageLeads.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="sales-page-container">
      {/* Lead Details / AI Assistant Drawer - shared across Sales panel */}
      <SalesLeadDrawer
        isOpen={isDrawerOpen && selectedLead !== null}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedLead(null);
          fetchLeads();
        }}
        lead={selectedLead}
        onScheduleFollowUp={(lead) => setScheduleLead(lead)}
        refreshKey={drawerRefreshKey}
      />

      <ScheduleFollowUpModal
        isOpen={scheduleLead !== null}
        onClose={() => setScheduleLead(null)}
        leadsList={pipelineLeads}
        presetLeadId={scheduleLead?.id}
        onConfirm={handleConfirmSchedule}
      />

      {stageError && (
        <div style={{ fontSize: "0.8rem", color: "#b91c1c", background: "#fef2f2", padding: "8px 10px", borderRadius: 8 }}>{stageError}</div>
      )}

      {/* Update Pipeline Stage Modal */}
      <Modal
        isOpen={isUpdateModalOpen}
        onClose={() => {
          setIsUpdateModalOpen(false);
          setUpdatingLead(null);
        }}
        title="Update Pipeline Stage"
        maxWidth="440px"
      >
        {updatingLead && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {/* Prospect Summary Info */}
            <div style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "10px 14px",
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-color)",
              borderRadius: "12px"
            }}>
              <div style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, #27272a 0%, var(--ink) 100%)",
                border: "1px solid rgba(255, 255, 255, 0.1)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: "0.85rem",
                flexShrink: 0
              }}>
                {updatingLead.name ? updatingLead.name.split(" ").map(n => n[0]).join("") : "P"}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700, color: "var(--text-main)" }}>
                  {updatingLead.name}
                </h4>
                <span style={{ fontSize: "0.775rem", color: "var(--text-muted)" }}>
                  {updatingLead.company || "Direct Client"}
                </span>
              </div>
              <span style={{
                fontSize: "0.7rem",
                fontWeight: 700,
                padding: "3px 8px",
                borderRadius: "6px",
                background: "var(--border-color)",
                color: "var(--text-subtle)"
              }}>
                {updatingLead.type || "SMB"}
              </span>
            </div>

            {/* Select Stage Grid */}
            <div>
              <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-subtle)", display: "block", marginBottom: "8px" }}>
                Select New Stage:
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                {PIPELINE_STAGES.map((s) => {
                  const isSelected = targetStage === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setTargetStage(s.key)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: isSelected ? "2px solid var(--brand)" : "1px solid var(--border-color)",
                        background: isSelected ? "var(--brand-soft)" : "#ffffff",
                        color: isSelected ? "var(--brand)" : "var(--ink)",
                        fontWeight: isSelected ? 700 : 600,
                        fontSize: "0.825rem",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                        textAlign: "left"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span
                          style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "50%",
                            backgroundColor: s.color,
                            flexShrink: 0
                          }}
                        />
                        <span>{s.label}</span>
                      </div>
                      {isSelected && <Check size={14} color="var(--brand)" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px" }}>
              <button
                type="button"
                className="crm-btn crm-btn-secondary"
                onClick={() => {
                  setIsUpdateModalOpen(false);
                  setUpdatingLead(null);
                }}
                style={{ height: "38px", padding: "0 16px", borderRadius: "8px", fontSize: "0.825rem" }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="crm-btn crm-btn-primary"
                onClick={handleApplyStage}
                style={{
                  height: "38px",
                  padding: "0 22px",
                  borderRadius: "8px",
                  fontSize: "0.825rem",
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "var(--brand-gradient)",
                  boxShadow: "var(--shadow-sm)"
                }}
              >
                <Check size={15} /> Apply
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Horizontal Stage Switcher Carousel with Proper Stage Names and Counts */}
      <div className="sales-pill-carousel" style={{ marginTop: "4px" }}>
        {PIPELINE_STAGES.map((st) => {
          const count = scopedLeads.filter(
            (l) => (l.stage || l.status || "New") === st.key
          ).length;

          return (
            <button
              key={st.key}
              type="button"
              className={`sales-filter-chip ${activeStage === st.key ? "active" : ""}`}
              onClick={() => setActiveStage(st.key)}
            >
              <span>{st.label}</span>
              <span className="sales-chip-count">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Stage Header Banner */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 2px" }}>
        <h3 style={{ fontSize: "0.95rem", fontWeight: 800, color: "var(--text-main)", margin: 0 }}>
          {activeStage} Stage ({currentStageLeads.length})
        </h3>
        <span style={{ fontSize: "0.725rem", color: "var(--text-muted)" }}>
          Swipe pills to change stage
        </span>
      </div>

      {/* Stage Prospects List */}
      <div className="sales-lead-cards-list">
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
            <Loader2 size={24} className="spin-icon" />
          </div>
        ) : currentStageLeads.length > 0 ? (
          paginatedStageLeads.map((lead) => {
            const initials = lead.name
              ? lead.name.split(" ").map((n) => n[0]).join("")
              : "P";

            const currentLeadStage = lead.stage || lead.status || "New";
            const currentLeadStageObj = PIPELINE_STAGES.find((s) => s.key === currentLeadStage) || PIPELINE_STAGES[0];

            return (
              <div
                key={lead.id}
                className="sales-mobile-lead-card"
                onClick={() => handleOpenLead(lead)}
              >
                <div className="lead-card-header">
                  <div className="lead-card-avatar-group">
                    <div className="lead-card-avatar">
                      {initials}
                    </div>
                    <div className="lead-card-info">
                      <h4 className="lead-card-name">{lead.name}</h4>
                      <span className="lead-card-company">{lead.company || "Direct Client"}</span>
                    </div>
                  </div>

                  <span className="lead-card-meta-item" style={{ fontSize: "0.7rem" }}>
                    {lead.type || "SMB"}
                  </span>
                </div>

                <div className="lead-card-meta-row">
                  {lead.source && (
                    <span className="lead-card-meta-item">
                      {lead.source}
                    </span>
                  )}
                  {lead.nextFollowUp && lead.nextFollowUp !== "-" && (
                    <span className="lead-card-meta-item" style={{ background: "#fef3c7", color: "#b45309" }}>
                      <Clock size={11} /> {lead.nextFollowUp}
                    </span>
                  )}
                </div>

                {/* Stage Status and Edit Button Row */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    background: "#ffffff",
                    padding: "8px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-color)",
                    boxShadow: "0 2px 6px rgba(0, 0, 0, 0.03)"
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                    <ArrowRightLeft size={13} color="var(--text-muted)" />
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-subtle)" }}>
                      Stage:
                    </span>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        backgroundColor: currentLeadStageObj.bg,
                        color: currentLeadStageObj.color,
                        fontSize: "0.75rem",
                        fontWeight: 700,
                      }}
                    >
                      <span
                        style={{
                          width: "6px",
                          height: "6px",
                          borderRadius: "50%",
                          backgroundColor: currentLeadStageObj.color,
                        }}
                      />
                      {currentLeadStageObj.label}
                    </span>
                  </div>

                  {/* Edit Icon Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenUpdateModal(lead);
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "5px 11px",
                      background: "#ffffff",
                      border: "1px solid var(--border-color)",
                      borderRadius: "8px",
                      color: "var(--brand)",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)"
                    }}
                    title="Change Stage"
                  >
                    <Edit3 size={13} />
                    <span>Edit</span>
                  </button>
                </div>

                <div className="lead-card-actions">
                  <span style={{ fontSize: "0.725rem", color: "var(--text-faint)" }}>
                    Tap card for details
                  </span>

                  <div className="lead-card-action-btns">
                    {lead.phone && (
                      <>
                        <a
                          href={`tel:${lead.phone}`}
                          className="btn-mobile-call"
                          onClick={(e) => e.stopPropagation()}
                          title="Call Lead"
                        >
                          <Phone size={13} />
                        </a>
                        <a
                          href={`https://wa.me/${lead.phone.replace(/[^0-9]/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-mobile-wa"
                          onClick={(e) => e.stopPropagation()}
                          title="WhatsApp"
                        >
                          <MessageSquare size={13} />
                        </a>
                      </>
                    )}
                  </div>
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
              border: "1.5px dashed var(--line-tint-strong)"
            }}
          >
            <p style={{ fontWeight: 800, color: "var(--text-main)", margin: "0 0 4px 0" }}>No prospects in {activeStage}</p>
            <span style={{ fontSize: "0.775rem", color: "var(--text-subtle)", fontWeight: 600 }}>
              Leads in this stage will appear here automatically.
            </span>
          </div>
        )}
      </div>

      {/* Responsive Pagination - Only < 1 2 > buttons */}
      <SalesPagination
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        pageSize={pageSize}
        totalItems={currentStageLeads.length}
      />
    </div>
  );
};
