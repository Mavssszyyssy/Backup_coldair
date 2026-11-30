import LoadingSkeleton from "../LoadingSkeleton";
import { Archive, ArrowCounterClockwise, Bell, CheckCircle } from "@phosphor-icons/react";
import { useRef } from "react";
import BoutiqueBox from "./BoutiqueBox";
import BoutiqueDrawer from "./BoutiqueDrawer";
import BoutiqueText from "./BoutiqueText";
import { BQ_COLORS } from "./BoutiqueTheme";
import { translateText } from "../../../utils/customerI18n";
import useAlertSelection from "../../../hooks/useAlertSelection";
import { AlertCheckbox, ArchiveAllAlerts, ArchivedAlertPages } from "../AlertArchiveControls";

/**
 * BOUTIQUE NOTIFICATIONS
 * High-end side drawer for user notifications and activity.
 */
export default function BoutiqueNotifications({
  isOpen,
  onClose,
  notifications = [],
  onNotificationClick,
  getNotificationRoute,
  onMarkAllAsRead,
  folder = "active",
  onChangeFolder,
  status = "ready",
  pendingAction = false,
  actionError,
  onMoveAlert,
  onArchiveAll,
  onArchiveSelected,
  archivePage,
  hasMoreArchived,
  onArchivePageChange,
  onRetry,
  currentLanguage = "English",
}) {
  const t = (value) => translateText(value, currentLanguage);
  const folderControls = useRef(null);
  const archived = folder === "archived";
  const moveLabel = t(archived ? "Restore" : "Archive");
  const MoveIcon = archived ? ArrowCounterClockwise : Archive;
  const hasNotifications = notifications.length > 0;
  const unreadCount = notifications.filter((n) => n.unread).length;
  const canSelect = !archived && Boolean(onArchiveSelected);
  const selection = useAlertSelection(canSelect ? notifications : [], `${isOpen}:${folder}`);

  return (
    <BoutiqueDrawer
      isOpen={isOpen}
      onClose={onClose}
      side="right"
      width="min(440px, 100vw)"
      title={t("Alerts")}
      currentLanguage={currentLanguage}
      className="bq-alert-drawer"
    >
      <BoutiqueBox
        className="bq-notif-wrapper"
        direction="column"
        height="100%"
        style={{ overflow: "hidden" }}
      >
        {onChangeFolder && (
          <div ref={folderControls} className="bq-notif-folders" role="group" aria-label={t("Alert folders")}>
            <button type="button" aria-pressed={!archived} disabled={pendingAction} onClick={() => onChangeFolder("active")}>{t("Current")}</button>
            <button type="button" aria-pressed={archived} disabled={pendingAction} onClick={() => onChangeFolder("archived")}>{t("Archived")}</button>
          </div>
        )}

        {!archived && hasNotifications && onArchiveAll && <ArchiveAllAlerts t={t} disabled={pendingAction} onArchive={onArchiveAll}
          selection={canSelect ? selection : undefined} onArchiveSelected={onArchiveSelected} />}
        {!archived && hasNotifications && (
          <BoutiqueBox
            direction="row"
            align="center"
            justify="space-between"
            wrap="wrap"
            gap="4px 12px"
            padding="6px var(--alert-gutter)"
            background={BQ_COLORS.bgAlt}
            className="bq-notif-header-extra"
            style={{ borderBottom: `1px solid ${BQ_COLORS.border}` }}
          >
            <BoutiqueBox className="bq-notif-summary">
              {unreadCount > 0 ? (
                <BoutiqueText
                  className="bq-unread-tag"
                  color="white"
                  size="10px"
                  weight={800}
                  style={{
                    borderRadius: "6px",
                    backgroundColor: BQ_COLORS.danger,
                    padding: "5px 10px",
                    display: "inline-block",
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  {currentLanguage === "Filipino" ? `${unreadCount} ${t("new alerts")}` : `YOU HAVE ${unreadCount} NEW ALERT${unreadCount > 1 ? "S" : ""}`}
                </BoutiqueText>
              ) : (
                <BoutiqueText
                  className="bq-all-read-tag"
                  size="10px"
                  weight={800}
                  color={BQ_COLORS.inkMuted}
                  style={{ letterSpacing: "0.1em", textTransform: "uppercase" }}
                >
                  {t("NO NEW ALERTS")}
                </BoutiqueText>
              )}
            </BoutiqueBox>
            {unreadCount > 0 && (
              <button type="button" className="bq-mark-all-btn" onClick={onMarkAllAsRead} disabled={pendingAction}>
                <CheckCircle size={18} weight="bold" /> {t("Mark all read")}
              </button>
            )}
          </BoutiqueBox>
        )}

        {actionError && <p role="alert" className="bq-notif-feedback">{t(actionError)}</p>}
        {status === "error" && (
          <div className="bq-notif-feedback">
            <span role="alert">{t("Unable to load alerts.")}</span>
            <button type="button" onClick={onRetry}>{t("Try again")}</button>
          </div>
        )}
        <BoutiqueBox
          key={folder}
          flex={1}
          className="bq-notif-list"
          style={{ overflowY: "auto" }}
        >
          {!hasNotifications && status === "loading" && <LoadingSkeleton label={t("Loading…")} variant="inline" />}
          {!hasNotifications && status === "ready" && (
            <BoutiqueBox
              align="center"
              justify="center"
              height="100%"
              color={BQ_COLORS.inkFaint}
              padding="60px 0"
              className="bq-notif-empty"
            >
              <Bell size={64} weight="bold" />
              <BoutiqueText variant="h3" margin="16px 0 0" weight={700}>
                {t(archived ? "No archived alerts." : "Your inbox is empty.")}
              </BoutiqueText>
            </BoutiqueBox>
          )}
          {notifications.map((notif) => (
            <div className={`bq-notif-entry ${notif.unread ? "unread" : ""}${canSelect && notif.id ? " has-alert-selection" : ""}`} key={notif.id}>
              {canSelect && notif.id && <AlertCheckbox item={notif} selection={selection} disabled={pendingAction} t={t} />}
              <div className="bq-notif-content">
                <button
                  type="button"
                  className="bq-notif-item"
                  aria-label={`${t(archived ? "Archived" : notif.unread ? "Unread" : "Read")} ${t("alert:")} ${notif.title}`}
                  disabled={pendingAction}
                  onClick={() => onNotificationClick?.(notif)}
                >
                  {["maintenance_due", "amp_due_soon", "amp_overdue"].includes(notif.category) ? (
                    <span className={`bq-notif-category ${notif.severity || "info"}`}>{t("AC maintenance")}</span>
                  ) : null}
                  <span className="bq-notif-heading">
                    <span className="bq-notif-title">{notif.title}</span>
                    <span className="bq-notif-dot" aria-hidden="true" />
                  </span>
                  <span className="bq-notif-msg">{notif.message}</span>
                  {getNotificationRoute?.(notif) && <span className="bq-notif-action">{t("Open related page")}</span>}
                </button>
                <div className="bq-notif-meta">
                  <span className="bq-notif-time">{notif.time}</span>
                  {onMoveAlert && notif.id && (
                    <button
                      type="button"
                      className="bq-notif-move"
                      aria-label={`${moveLabel}: ${notif.title}`}
                      disabled={pendingAction}
                      onClick={async (event) => {
                        const button = event.currentTarget;
                        const moved = await onMoveAlert(notif);
                        if (moved && (document.activeElement === button || document.activeElement === document.body)) {
                          folderControls.current?.querySelector('[aria-pressed="true"]')?.focus();
                        }
                      }}
                    >
                      <MoveIcon size={16} aria-hidden="true" /> {moveLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </BoutiqueBox>
        {archived && <ArchivedAlertPages page={archivePage} hasMore={hasMoreArchived} onChange={onArchivePageChange}
          disabled={pendingAction || status === "loading"} t={t} />}
      </BoutiqueBox>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .bq-mark-all-btn {
            background: none; border: none; color: ${BQ_COLORS.inkMuted};
            font-family: inherit; font-size: 12px; font-weight: 700;
            cursor: pointer; display: flex; align-items: center; gap: 6px; min-height: 44px;
            transition: color 0.2s;
        }
        .bq-mark-all-btn:hover { color: ${BQ_COLORS.ink}; }
        .bq-notif-wrapper button:disabled { cursor: wait; }
        .bq-notif-folders {
            display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px;
            padding: 12px clamp(12px, 5vw, 32px); border-bottom: 1px solid ${BQ_COLORS.border};
        }
        .bq-notif-folders button, .bq-notif-move, .bq-notif-feedback button {
            min-height: 44px; padding: 6px 12px; border: 1px solid ${BQ_COLORS.border};
            border-radius: 8px; background: ${BQ_COLORS.surface}; color: ${BQ_COLORS.ink};
            font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; overflow-wrap: anywhere;
        }
        .bq-notif-folders button[aria-pressed="true"] {
            background: ${BQ_COLORS.bgAlt}; border-color: ${BQ_COLORS.accent};
            box-shadow: inset 0 -2px ${BQ_COLORS.accent};
        }
        .bq-notif-feedback { padding: 12px clamp(12px, 5vw, 32px); color: ${BQ_COLORS.ink}; }
        .bq-notif-feedback button { margin-inline-start: 8px; }
        .bq-alert-drawer .bq-drawer-content { min-height: 0; overflow: hidden; }
        .bq-notif-wrapper { --alert-gutter: clamp(12px, 5vw, 28px); min-height: 0; }
        .bq-notif-list { min-height: 0; scrollbar-width: thin; scrollbar-gutter: stable; }

        .bq-notif-entry {
            display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px;
            padding: 14px var(--alert-gutter) 12px;
            border-inline-start: 4px solid transparent; border-bottom: 1px solid ${BQ_COLORS.border};
            background: ${BQ_COLORS.surface};
        }
        .bq-notif-entry.has-alert-selection {
            grid-template-columns: 44px minmax(0, 1fr);
            padding-inline-start: max(0px, calc(var(--alert-gutter) - 12px));
        }
        .bq-notif-entry > .alert-item-selection { margin-block-start: -11px; }
        .bq-notif-entry.unread { background: #f8fbff; border-inline-start-color: ${BQ_COLORS.accent}; }
        :root[data-theme="dark"] .bq-notif-entry.unread { background: ${BQ_COLORS.bgAlt}; }
        .bq-notif-item {
            display: block; width: 100%; padding: 0; border: 0; background: transparent;
            color: ${BQ_COLORS.ink}; font: inherit; text-align: start; cursor: pointer;
        }
        .bq-notif-item:hover:not(:disabled) .bq-notif-title { text-decoration: underline; text-underline-offset: 2px; }
        .bq-notif-move:hover:not(:disabled) { background: ${BQ_COLORS.bg}; }
        .bq-notif-item:focus-visible, .bq-notif-move:focus-visible { outline: 2px solid ${BQ_COLORS.accent}; outline-offset: 2px; }
        .bq-notif-content { min-width: 0; overflow-wrap: anywhere; }
        .bq-notif-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
        .bq-notif-title { font-size: max(var(--app-type-caption), 15px); line-height: 1.4; font-weight: 700; }
        .bq-notif-msg {
            display: block; margin-block-start: 3px; white-space: pre-wrap;
            color: ${BQ_COLORS.inkMuted}; font-size: max(var(--app-type-caption), 14px); line-height: 1.5;
        }
        .bq-notif-action { display: inline-block; margin-top: 6px; color: ${BQ_COLORS.accent}; font-size: 13px; font-weight: 700; }
        .bq-notif-meta {
            display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px;
            margin-block-start: 8px;
        }
        .bq-notif-time { color: ${BQ_COLORS.inkMuted}; font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
        .bq-notif-move {
            display: inline-flex; align-items: center; gap: 6px;
            margin-inline-start: auto;
        }

        .bq-notif-dot {
            width: 8px; height: 8px; border-radius: 50%; background: ${BQ_COLORS.accent};
            margin-block-start: 7px; flex-shrink: 0; visibility: hidden;
        }
        .bq-notif-entry.unread .bq-notif-dot { visibility: visible; }
        .bq-notif-category {
            display: inline-flex; width: fit-content; margin-bottom: 7px; padding: 3px 8px;
            border-radius: 999px; background: #dbeafe; color: #1d4ed8;
            font-size: 10px; line-height: 1.2; font-weight: 800; letter-spacing: .05em; text-transform: uppercase;
        }
        .bq-notif-category.warning { background: #fef3c7; color: #92400e; }
        .bq-notif-category.critical { background: #fee2e2; color: #b91c1c; }
      `,
        }}
      />
    </BoutiqueDrawer>
  );
}
