import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Clock, Loader2, UserPlus, AlertTriangle, ChevronRight } from "lucide-react";
import { notificationsApi, NOTIFICATIONS_CHANGED_EVENT } from "../../../api/notificationsApi";
import "./SalesPages.css";

const TABS = [
  { key: "All", match: () => true },
  { key: "Unread", match: (n) => !n.isRead },
  { key: "Follow-ups", match: (n) => n.type === "FOLLOWUP_REMINDER" },
  { key: "Leads", match: (n) => n.type === "LEAD_ASSIGNMENT" || n.type === "NEW_LEAD" },
];

const ICONS = {
  FOLLOWUP_REMINDER: Clock,
  LEAD_ASSIGNMENT: UserPlus,
  NEW_LEAD: UserPlus,
  IMPORTANT_ACTIVITY: AlertTriangle,
};

const timeAgo = (date) => {
  const mins = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
};

// Where tapping a notification takes the rep.
const targetFor = (n) => {
  if (n.data?.followUpId) return "/sales/follow-ups";
  if (n.data?.leadId) return `/sales/leads?lead=${n.data.leadId}`;
  return null;
};

export const SalesNotifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("All");

  const load = useCallback(() => {
    return notificationsApi
      .getAll()
      .then((data) => setNotifications(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const filtered = useMemo(() => notifications.filter(TABS.find((t) => t.key === activeTab).match), [notifications, activeTab]);

  const markAll = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    notificationsApi
      .markAllRead()
      .catch(() => {})
      .finally(() => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT)));
  };

  const openNotification = (n) => {
    if (!n.isRead) {
      setNotifications((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      notificationsApi
        .markRead(n._id)
        .catch(() => {})
        .finally(() => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT)));
    }
    const target = targetFor(n);
    if (target) navigate(target);
  };

  return (
    <div className="sales-page-container">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--text-main)", margin: 0 }}>Notifications</h2>
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{unreadCount} unread</span>
        </div>
        {unreadCount > 0 && (
          <button type="button" className="crm-btn crm-btn-secondary crm-btn-xs" onClick={markAll}>
            <CheckCheck size={14} /> Mark all read
          </button>
        )}
      </div>

      <div className="sales-pill-carousel">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`sales-filter-chip ${activeTab === t.key ? "active" : ""}`}
            onClick={() => setActiveTab(t.key)}
          >
            <span>{t.key}</span>
            <span className="sales-chip-count">{notifications.filter(t.match).length}</span>
          </button>
        ))}
      </div>

      <div className="sales-lead-cards-list">
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
            <Loader2 size={24} className="spin-icon" />
          </div>
        ) : filtered.length > 0 ? (
          filtered.map((n) => {
            const Icon = ICONS[n.type] || Bell;
            const isEscalation = /overdue/i.test(n.title);
            return (
              <button
                key={n._id}
                type="button"
                className="sales-mobile-lead-card"
                onClick={() => openNotification(n)}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "12px",
                  textAlign: "left",
                  width: "100%",
                  cursor: "pointer",
                  borderLeft: n.isRead ? undefined : `4px solid ${isEscalation ? "#dc2626" : "var(--brand)"}`,
                  opacity: n.isRead ? 0.75 : 1,
                }}
              >
                <span
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    background: isEscalation ? "#fef2f2" : "var(--brand-soft)",
                    color: isEscalation ? "#b91c1c" : "var(--brand)",
                  }}
                >
                  <Icon size={15} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                    <strong style={{ fontSize: "0.85rem", color: "var(--text-main)" }}>{n.title}</strong>
                    <span style={{ fontSize: "0.7rem", color: "var(--text-faint)", whiteSpace: "nowrap" }}>{timeAgo(n.createdAt)}</span>
                  </span>
                  <span style={{ display: "block", fontSize: "0.775rem", color: "var(--text-muted)", marginTop: "2px" }}>{n.message}</span>
                </span>
                {targetFor(n) && <ChevronRight size={15} style={{ color: "var(--text-faint)", alignSelf: "center", flexShrink: 0 }} />}
              </button>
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
            <p style={{ fontWeight: 800, color: "var(--text-main)", margin: "0 0 4px 0" }}>No notifications</p>
            <span style={{ fontSize: "0.775rem", color: "var(--text-subtle)", fontWeight: 600 }}>
              Lead assignments and follow-up reminders will appear here.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
