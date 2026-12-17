import { ROLE_LABELS, budgetMessage, budgetState, type RoleId } from "@keyrig/core";
import { formatUsd } from "@keyrig/providers";
import { MAX_THREADS, threadPreview, type StoredThread } from "../../stores/threads";
import { BrandLockup } from "../../components/ui/BrandLockup";
import { Icon, type IconName } from "../../components/ui/Icon";
import { Link, type WorkspaceView } from "../router";

interface ThreadRailProps {
  username: string;
  role: RoleId | null;
  view: WorkspaceView;
  threads: StoredThread[];
  activeId: string;
  search: string;
  onSearch: (value: string) => void;
  onNewChat: () => void;
  onOpenThread: (thread: StoredThread) => void;
  onDeleteThread: (id: string) => void;
  budget: ReturnType<typeof budgetState>;
  budgetStop: boolean;
  atCap: boolean;
  onContinue: () => void;
  onSignOut: () => void;
}

const NAV: ReadonlyArray<{ view: WorkspaceView; label: string; path: "/app" | "/app/chat" | "/app/arena" | "/app/settings"; icon: IconName }> = [
  { view: "home", label: "Dashboard", path: "/app", icon: "home" },
  { view: "chat", label: "Chat", path: "/app/chat", icon: "chat" },
  { view: "arena", label: "Arena", path: "/app/arena", icon: "arena" },
  { view: "settings", label: "Settings", path: "/app/settings", icon: "settings" },
];

/** The cost of the thread. An answer with no price is unknown, not free (PR-03). */
function costLabel(thread: StoredThread): string | null {
  let known = 0;
  let unknown = false;
  for (const message of thread.messages) {
    if (message.costUsd === undefined) {
      continue;
    }
    if (message.pricingKnown === false) {
      unknown = true;
    } else {
      known += message.costUsd;
    }
  }
  if (unknown && known === 0) {
    return "cost unknown";
  }
  if (known === 0) {
    return null;
  }
  return unknown ? `${formatUsd(known, true)} + unknown` : formatUsd(known, true);
}

/** The one navigation: brand, views, recent chats, budget and sign-out. */
export function ThreadRail({
  username,
  role,
  view,
  threads,
  activeId,
  search,
  onSearch,
  onNewChat,
  onOpenThread,
  onDeleteThread,
  budget,
  budgetStop,
  atCap,
  onContinue,
  onSignOut,
}: ThreadRailProps) {
  const visibleThreads = view === "chat" ? threads : threads.slice(0, 5);

  return (
    <aside className="ws-rail">
      <div className="ws-rail-head">
        <Link to="/app" className="ws-brand" aria-label="keyrig dashboard">
          <BrandLockup height={22} />
        </Link>
        <span className="ws-vault">
          <span className="ws-vault-dot" />
          <span className="ws-vault-text">Vault unlocked</span>
        </span>
      </div>

      <nav className="ws-nav" aria-label="Main">
        {NAV.map((item) => (
          <Link
            key={item.view}
            to={item.path}
            className="ws-nav-item"
            aria-label={item.label}
            aria-current={view === item.view ? "page" : undefined}
          >
            <Icon name={item.icon} size={15} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <button type="button" className="btn btn--primary btn--sm ws-new" onClick={onNewChat}>
        <Icon name="plus" size={13} />
        New chat
      </button>

      {view === "chat" ? (
        <label className="ws-search">
          <Icon name="search" size={13} />
          <input
            value={search}
            placeholder="Search chats"
            aria-label="Search chats"
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
      ) : (
        <span className="ws-rail-label">Recent chats</span>
      )}

      <ol className="ws-threads">
        {visibleThreads.length === 0 ? <li className="ws-rail-empty">No chats yet.</li> : null}
        {visibleThreads.map((thread) => {
          const cost = costLabel(thread);
          return (
            <li key={thread.id}>
              <button
                type="button"
                className="ws-thread"
                aria-current={thread.id === activeId}
                onClick={() => onOpenThread(thread)}
              >
                <span className="ws-thread-title">{thread.title}</span>
                <span className="ws-thread-preview">{threadPreview(thread) || "No message yet"}</span>
                <span className="ws-thread-meta">
                  {thread.messages.length} {thread.messages.length === 1 ? "message" : "messages"}
                  {cost === null ? "" : ` · ${cost}`}
                </span>
              </button>
              {view === "chat" ? (
                <button
                  type="button"
                  className="ws-thread-del"
                  data-fx="off"
                  aria-label={`Delete ${thread.title}`}
                  onClick={() => onDeleteThread(thread.id)}
                >
                  <Icon name="trash" size={12} />
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="ws-budget">
        <div className="ws-budget-row">
          <span>{budget.limitUsd === null ? "Today" : "Budget"}</span>
          <strong className="mono">
            {budget.limitUsd === null
              ? formatUsd(budget.spentUsd, budget.pricingKnown)
              : `${formatUsd(budget.spentUsd, budget.pricingKnown)} / ${formatUsd(budget.limitUsd)}`}
          </strong>
        </div>
        <div className="ws-budget-bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.round(budget.ratio * 100))}%` }} />
        </div>
        {budget.level === "unknown" ? <p className="ws-rail-note">{budgetMessage(budget)}</p> : null}
        {budgetStop ? (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onContinue}>
            Continue this session
          </button>
        ) : null}
      </div>

      {view === "chat" && atCap ? (
        <p className="ws-rail-note">
          This device keeps {MAX_THREADS} chats. A new chat removes the oldest one.
        </p>
      ) : null}

      <footer className="ws-rail-foot">
        <span className="status-chip" data-state="unlocked">
          <span className="status-dot" />
          {username}
        </span>
        <span className="ws-status">{role ? ROLE_LABELS[role] : "No role"} · Local only</span>
        <button
          type="button"
          className="btn btn--ghost btn--sm ws-signout"
          aria-label={`Sign out of ${username}`}
          onClick={onSignOut}
        >
          <Icon name="lock" size={12} />
          Sign out
        </button>
      </footer>
    </aside>
  );
}
