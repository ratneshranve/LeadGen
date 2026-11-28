import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCheck, Users, Calendar, ArrowRightLeft, AlertTriangle, Bell, Loader2 } from "lucide-react";
import { notificationsApi, NOTIFICATIONS_CHANGED_EVENT } from "../../../../api/notificationsApi";
import { ToastNotification } from "../AddLead/components/ToastNotification";
import "./Notifications.css";

const TABS = [
  { key: "All", match: () => true },
  { key: "Unread", match: (n) => !n.isRead },
  { key: "Leads", match: (n) => n.type === "NEW_LEAD" || n.type === "LEAD_ASSIGNMENT" },
  { key: "Follow-ups", match: (n) => n.type === "FOLLOWUP_REMINDER" || n.type === "TASK_REMINDER" },
  { key: "Activity", match: (n) => n.type === "IMPORTANT_ACTIVITY" || n.type === "SYSTEM" },
];

const TYPE_LABELS = {
  NEW_LEAD: "NEW LEAD",
  LEAD_ASSIGNMENT: "ASSIGNMENT",
  FOLLOWUP_REMINDER: "FOLLOW-UP",
  TASK_REMINDER: "TASK",
  IMPORTANT_ACTIVITY: "ACTIVITY",
  SYSTEM: "SYSTEM",
};

const getNotifIcon = (n) => {
  if (/overdue/i.test(n.title)) return <AlertTriangle size={16} style={{ color: "#dc2626" }} />;
  switch (n.type) {
    case "NEW_LEAD": return <Users size={16} className="text-indigo" />;
    case "LEAD_ASSIGNMENT": return <ArrowRightLeft size={16} className="text-sky" />;
    case "FOLLOWUP_REMINDER":
    case "TASK_REMINDER": return <Calendar size={16} className="text-amber" />;
    default: return <Bell size={16} className="text-indigo" />;
  }
};

const timeAgo = (date) => {
  const mins = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} day${days !== 1 ? "s" : ""} ago`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
};

// Where clicking a notification takes the admin.
const targetFor = (n) => {
  if (n.data?.leadId) return `/admin/leads/${n.data.leadId}/edit`;
  if (n.data?.followUpId) return "/admin/follow-ups";
  return null;
};

export const Notifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTab, setSelectedTab] = useState("All");
  const [toastMessage, setToastMessage] = useState("");
  const [isToastOpen, setIsToastOpen] = useState(false);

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
  const filteredNotifs = useMemo(
    () => notifications.filter(TABS.find((t) => t.key === selectedTab).match),
    [notifications, selectedTab]
  );

  const notifyChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    notificationsApi
      .markAllRead()
      .then(() => {
        setToastMessage("All notifications marked as read");
        setIsToastOpen(true);
      })
      .catch(() => load())
      .finally(notifyChanged);
  };

  const handleOpen = (n) => {
    if (!n.isRead) {
      setNotifications((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      notificationsApi.markRead(n._id).catch(() => {}).finally(notifyChanged);
    }
    const target = targetFor(n);
    if (target) navigate(target);
  };

  return (
    <div className="notifications-page">
      <ToastNotification message={toastMessage} isOpen={isToastOpen} onClose={() => setIsToastOpen(false)} />

      {/* Header Banner */}
      <div className="notif-header-banner">
        <div>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0f172a", margin: 0 }}>
            Admin Activity & Lead Work Feed
          </h2>
          <p className="page-desc" style={{ marginTop: "4px" }}>
            New leads, assignments, overdue follow-up escalations and important sales activity.
          </p>
        </div>

        <div className="header-actions-group">
          <button className="crm-btn crm-btn-primary" onClick={handleMarkAllRead} disabled={unreadCount === 0}>
            <CheckCheck size={16} /> Mark all as read
          </button>
        </div>
      </div>

      <div className="notif-summary-row">
        <div className="summary-pill active-unread" style={{ background: "var(--surface-gradient)", border: "1px solid var(--line-tint)", color: "#0f172a" }}>
          <Bell size={14} className="text-primary" />
          <span style={{ color: "#334155", fontWeight: 700 }}>Unread Notifications:</span>
          <strong style={{ color: "var(--brand-contrast)", fontWeight: 700 }}>{unreadCount}</strong>
        </div>
      </div>

      <div className="crm-card notif-main-card" style={{ background: "var(--surface-gradient)", border: "1px solid var(--border-color)", boxShadow: "var(--shadow-sm)" }}>
        <div className="notif-tabs-bar">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-btn ${selectedTab === t.key ? "active" : ""}`}
              onClick={() => setSelectedTab(t.key)}
            >
              {t.key} {t.key === "Unread" && unreadCount > 0 && `(${unreadCount})`}
            </button>
          ))}
        </div>

        <div className="notif-items-list">
          {isLoading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "40px" }}>
              <Loader2 size={22} className="spin-icon" />
            </div>
          ) : filteredNotifs.length > 0 ? (
            filteredNotifs.map((n) => (
              <div
                key={n._id}
                className={`notif-item-row ${!n.isRead ? "unread-row" : ""}`}
                onClick={() => handleOpen(n)}
                style={{ cursor: "pointer" }}
              >
                <div className="notif-icon-circle">{getNotifIcon(n)}</div>

                <div className="notif-content-flex">
                  <div className="title-row">
                    <span className="notif-type-tag">{TYPE_LABELS[n.type] || n.type}</span>
                    <h4 className="notif-title-text">{n.title}</h4>
                  </div>
                  <p className="notif-desc-text">{n.message}</p>
                  <span className="notif-timestamp">{timeAgo(n.createdAt)}</span>
                </div>

                <div className="notif-actions-right">
                  {!n.isRead && <span className="unread-dot" title="Unread" />}
                </div>
              </div>
            ))
          ) : (
            <div className="empty-table-cell text-center" style={{ padding: "40px" }}>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: 600 }}>
                No notifications found for {selectedTab}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
