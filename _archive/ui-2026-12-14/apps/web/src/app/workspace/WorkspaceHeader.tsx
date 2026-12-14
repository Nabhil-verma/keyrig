import { formatUsd } from "@keyrig/providers";
import { BrandLockup } from "../../components/ui/BrandLockup";
import { Icon } from "../../components/ui/Icon";

type WorkspaceView = "home" | "chat" | "arena";

interface WorkspaceHeaderProps {
  username: string;
  view: WorkspaceView;
  onView: (view: WorkspaceView) => void;
  /** The cost of this session only. */
  totalCost: number;
  /** PR-03: false when this session holds a call with no price. */
  pricingKnown: boolean;
  theme: "dark" | "light";
  canExport: boolean;
  onExport: () => void;
  onShareReceipt: () => void;
  onToggleTheme: () => void;
  onOpenKeys: () => void;
  onSignOut: () => void;
}

/** The top bar of the workspace: the brand, the view tabs and the session actions. */
export function WorkspaceHeader({
  username,
  view,
  onView,
  totalCost,
  pricingKnown,
  theme,
  canExport,
  onExport,
  onShareReceipt,
  onToggleTheme,
  onOpenKeys,
  onSignOut,
}: WorkspaceHeaderProps) {
  return (
    <header className="ws-top">
      <span className="ws-brand">
        <BrandLockup height={24} />
      </span>

      <div className="ws-top-tabs" role="tablist" aria-label="View">
        <button
          type="button"
          role="tab"
          aria-selected={view === "home"}
          className="ws-top-tab"
          onClick={() => onView("home")}
        >
          <Icon name="home" size={13} />
          Home
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "chat"}
          className="ws-top-tab"
          onClick={() => onView("chat")}
        >
          <Icon name="chat" size={13} />
          Chat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "arena"}
          className="ws-top-tab"
          onClick={() => onView("arena")}
        >
          <Icon name="arena" size={13} />
          Arena
        </button>
      </div>

      <div className="ws-top-actions">
        <span className="status-chip" data-state="unlocked">
          <span className="status-dot" />
          {username}
        </span>
        <span className="chip mono" title="The cost of this session">
          {formatUsd(totalCost, pricingKnown)}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Export this chat as Markdown"
          title="Export this chat"
          disabled={!canExport}
          onClick={onExport}
        >
          <Icon name="download" size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Download the receipt card"
          title="Receipt card"
          disabled={!canExport}
          onClick={onShareReceipt}
        >
          <Icon name="share" size={15} />
        </button>
        <button
          type="button"
          className="icon-button ws-top-keys"
          aria-label="Open the key vault"
          title="Keys"
          onClick={onOpenKeys}
        >
          <Icon name="key" size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}
          onClick={onToggleTheme}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} size={15} />
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          aria-label={`Sign out of ${username}`}
          onClick={onSignOut}
        >
          <Icon name="lock" size={12} />
          Sign out
        </button>
      </div>
    </header>
  );
}
