import type {
  AccountRecord,
  KeyVault,
  KeyView,
  RoleAssignment,
  RoleId,
} from "@keyrig/core";
import type { ProviderManifest } from "@keyrig/providers";
import type { StorageLike } from "@keyrig/shared";
import { APP_SECTIONS, type AppSection } from "../router";
import { KeyPanel } from "../../components/KeyPanel";
import { SuperKeysPanel } from "../../components/SuperKeysPanel";
import { RolesPanel } from "../../components/RolesPanel";
import { ConnectionsPanel } from "../../components/ConnectionsPanel";
import { BackendPanel } from "../../components/BackendPanel";
import { AppearanceSection } from "../../pages/settings/AppearanceSection";
import { AppSection as AppSettingsSection } from "../../pages/settings/AppSection";
import { ConnectorsSection } from "../../pages/settings/ConnectorsSection";
import { GuardrailsSection } from "../../pages/settings/GuardrailsSection";
import { PluginsSection } from "../../pages/settings/PluginsSection";
import { ProfileSection } from "../../pages/settings/ProfileSection";
import { SkillsSection } from "../../pages/settings/SkillsSection";
import { ToolsSection } from "../../pages/settings/ToolsSection";
import type { AccountConnections } from "../../stores/connections";
import { Icon } from "../../components/ui/Icon";

const LABELS: Record<AppSection, string> = {
  keys: "Keys",
  providers: "Providers",
  appearance: "Appearance",
  chat: "Chat and agent",
  connections: "Connections",
  account: "Account",
};

interface SettingsScreenProps {
  section: AppSection;
  onSection: (section: AppSection) => void;
  username: string;
  role: RoleId | null;
  vault: KeyVault;
  keys: KeyView[];
  manifests: readonly ProviderManifest[];
  canManageKeys: boolean;
  canAssignRoles: boolean;
  onKeysChanged: () => void;
  connections: AccountConnections | null;
  store: StorageLike | null;
  onConnectionsChanged: (next: AccountConnections) => void;
  accounts: AccountRecord[];
  assignments: RoleAssignment[];
  roleError: string | null;
  onAssign: (target: string, next: RoleId) => void;
  onSignOut: () => void;
}

/** `/app/settings`. One signed-in page. The key form lives here and nowhere else. */
export function SettingsScreen({
  section,
  onSection,
  username,
  role,
  vault,
  keys,
  manifests,
  canManageKeys,
  canAssignRoles,
  onKeysChanged,
  connections,
  store,
  onConnectionsChanged,
  accounts,
  assignments,
  roleError,
  onAssign,
  onSignOut,
}: SettingsScreenProps) {
  return (
    <div className="app-settings">
      <header className="app-page-head">
        <span className="eyebrow eyebrow--amber">Settings</span>
        <h1>Settings and API keys</h1>
        <p>The keys, the look, the tools and the account stay in this browser.</p>
      </header>

      <div className="app-settings-grid">
        <nav className="app-settings-nav" aria-label="Settings sections">
          {APP_SECTIONS.map((item) => (
            <button
              key={item}
              type="button"
              className="app-settings-link"
              aria-current={section === item ? "page" : undefined}
              onClick={() => onSection(item)}
            >
              {LABELS[item]}
            </button>
          ))}
        </nav>

        <div className="app-settings-content">
          {section === "keys" ? (
            <div className="settings-stack">
              <KeyPanel
                vault={vault}
                username={username}
                keys={keys}
                manifests={manifests}
                onChanged={onKeysChanged}
                canManage={canManageKeys}
              />
              <SuperKeysPanel
                vault={vault}
                keys={keys}
                manifests={manifests}
                onChanged={onKeysChanged}
                canManage={canManageKeys}
              />
              {canAssignRoles && role !== null ? (
                <RolesPanel
                  accounts={accounts}
                  assignments={assignments}
                  currentUser={username}
                  actorRole={role}
                  error={roleError}
                  onAssign={onAssign}
                />
              ) : null}
              <section className="settings-panel">
                <h2>Lock the vault</h2>
                <p className="hint">Signing out locks the vault and removes the keys from memory.</p>
                <button type="button" className="btn btn--ghost btn--sm" onClick={onSignOut}>
                  <Icon name="lock" size={12} />
                  Lock the vault and sign out
                </button>
              </section>
            </div>
          ) : null}

          {section === "providers" ? (
            <div className="settings-stack">
              <PluginsSection />
              <section className="settings-panel">
                <h2>The chat route</h2>
                <p className="hint">
                  The model, key and base URL belong to a chat. Change them in the chat header. A key
                  for a provider is added in Keys.
                </p>
              </section>
            </div>
          ) : null}

          {section === "appearance" ? (
            <div className="settings-stack">
              <AppearanceSection />
            </div>
          ) : null}

          {section === "chat" ? (
            <div className="settings-stack">
              <AppSettingsSection />
              <ToolsSection />
              <GuardrailsSection />
              <SkillsSection />
            </div>
          ) : null}

          {section === "connections" ? (
            <div className="settings-stack">
              <ConnectorsSection />
              {connections !== null && store !== null ? (
                <ConnectionsPanel
                  vault={vault}
                  connections={connections}
                  store={store}
                  onChanged={onConnectionsChanged}
                />
              ) : (
                <p className="hint">Sign in again to read the profile connections.</p>
              )}
            </div>
          ) : null}

          {section === "account" ? (
            <div className="settings-stack">
              <ProfileSection />
              <BackendPanel />
              <section className="settings-panel">
                <h2>Session</h2>
                <p className="hint">Signing out locks the vault and keeps this browser clean.</p>
                <button type="button" className="btn btn--ghost btn--sm" onClick={onSignOut}>
                  <Icon name="lock" size={12} />
                  Lock the vault and sign out
                </button>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
