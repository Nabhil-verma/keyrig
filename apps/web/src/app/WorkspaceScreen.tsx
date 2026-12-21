import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AccountRecord,
  AgentApprovalRequest,
  KeyView,
  RoleAssignment,
  RoleId,
  SignedInAccount,
} from "@keyrig/core";
import {
  accountStorage,
  accountVaultStorageKeys,
  assignRole,
  budgetMessage,
  budgetState,
  buildSystemPrompt,
  can,
  POOL_PROVIDER_ID,
  ensureAccountRole,
  importVault,
  listAccounts,
  readAssignments,
  signIn,
  signUp,
} from "@keyrig/core";
import { BUILTIN_MANIFESTS } from "@keyrig/providers";
import { ArenaPanel } from "../components/ArenaPanel";
import { ChatPanel } from "../components/ChatPanel";
import { Dashboard } from "./workspace/Dashboard";
import { Inspector, type InspectTab } from "./workspace/Inspector";
import { SettingsScreen } from "./settings/SettingsScreen";
import { appView, navigate, useRoute, type AppSection } from "./router";
import { RoutePopover } from "./workspace/RoutePopover";
import { SignedOutStage } from "./workspace/SignedOutStage";
import { ThreadRail } from "./workspace/ThreadRail";
import { UndoDeleteBar } from "./workspace/UndoDeleteBar";

import { readConnections, type AccountConnections } from "../stores/connections";
import { useSettings } from "../stores/settings";
import {
  atMessageCap,
  atThreadCap,
  MAX_THREADS_MESSAGES,
  threadPreview,
  titleFrom,
} from "../stores/threads";
import { activeTools, useAgentSettings } from "../stores/toolSettings";
import { newId, type ArenaResult } from "../lib/uiTypes";
import { downloadText, fileSafeName, threadToMarkdown } from "../lib/threadExport";
import { threadReceiptSvg } from "../lib/receipt";
import { Icon } from "../components/ui/Icon";
import { Workspace, type WorkspaceFile } from "../stores/workspace";
import { browserStorage } from "../lib/browserStorage";
import { shouldAutoLock } from "../lib/autoLock";
import { safeError } from "../lib/chatTurnHelpers";
import { useChatRoute } from "./workspace/useChatRoute";
import { useChatThreads } from "./workspace/useChatThreads";
import { useChatTurns } from "./workspace/useChatTurns";
import { useSpendTracking } from "./workspace/useSpendTracking";

const storage = browserStorage();

export default function App() {
  const settings = useSettings();
  /** A disabled provider pack leaves the key and route pickers. */
  const enabledManifests = useMemo(() => {
    const enabled = BUILTIN_MANIFESTS.filter((item) => !settings.disabledProviders.includes(item.id));
    return enabled.length > 0 ? enabled : BUILTIN_MANIFESTS;
  }, [settings.disabledProviders]);

  const [session, setSession] = useState<SignedInAccount | null>(null);
  /** B8: the reason that this tab signed out. */
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [keys, setKeys] = useState<KeyView[]>([]);
  const [role, setRole] = useState<RoleId | null>(null);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [connections, setConnections] = useState<AccountConnections | null>(null);
  const [approval, setApproval] = useState<AgentApprovalRequest | null>(null);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const route = useRoute();
  const view = appView(route) ?? "home";
  const settingsSection: AppSection = route.startsWith("/app/settings/")
    ? (route.split("/")[3] as AppSection)
    : "keys";
  const setView = useCallback((next: "home" | "chat" | "arena"): void => {
    navigate(next === "home" ? "/app" : `/app/${next}`);
  }, []);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [overBudget, setOverBudget] = useState(false);
  const [search, setSearch] = useState("");
  const [routeOpen, setRouteOpen] = useState(false);
  const [inspect, setInspect] = useState<InspectTab>("outbound");
  const agentSettings = useAgentSettings();

  const abortRef = useRef<AbortController | null>(null);
  const approvalRef = useRef<((decision: "approve" | "deny") => void) | null>(null);
  const detailsButtonRef = useRef<HTMLButtonElement | null>(null);
  const detailsPanelRef = useRef<HTMLElement | null>(null);
  const lastActivityRef = useRef(Date.now());
  const hiddenAtRef = useRef<number | null>(null);

  const accountStore = useMemo(
    () => (session === null ? null : accountStorage(storage, session.username)),
    [session],
  );
  /** AS-05: one workspace for the signed-in account. */
  const workspace = useMemo(
    () => (accountStore === null ? null : new Workspace({ storage: accountStore })),
    [accountStore],
  );
  const refreshFiles = useCallback(() => {
    setFiles(workspace === null ? [] : workspace.files());
  }, [workspace]);

  const spend = useSpendTracking(storage);
  const {
    catalog,
    catalogSource,
    catalogWarning,
    providerId,
    modelId,
    setModelId,
    keyId,
    setKeyId,
    baseUrl,
    setBaseUrl,
    manifest,
    needsKey,
    models,
    catalogModel,
    pricing,
    providerKeys,
    selectedKey,
    providerModels,
    modelsBusy,
    modelsError,
    baseUrlCheck,
    customBaseBlocked,
    effectiveBaseUrl,
    restoreRoute,
    changeProvider,
    reloadModels,
  } = useChatRoute({
    storage,
    username: session?.username ?? null,
    session,
    keys,
    role,
    manifests: enabledManifests,
    rememberRoute: settings.rememberRoute,
  });

  const abortTurn = (): void => {
    abortRef.current?.abort();
  };
  const leaveThread = (): void => {
    abortRef.current?.abort();
    approvalRef.current?.("deny");
    approvalRef.current = null;
    setApproval(null);
  };

  const {
    threads,
    activeId,
    activeThread,
    messages,
    setMessages,
    arenaRun,
    setArenaRun,
    pendingUndo,
    loadAccount,
    clear: clearThreads,
    openThread,
    newChat,
    deleteThread,
    undoLastDelete,
    dismissUndo,
    threadForExport,
  } = useChatThreads({
    storage,
    username: session?.username ?? null,
    canDelete: !streaming,
    onAbortTurn: abortTurn,
    onLeaveThread: leaveThread,
    onShowChat: () => setView("chat"),
  });

  /** AS-06: one guard prompt for every request of this session. */
  const systemPromptText = useMemo(
    () => buildSystemPrompt({ instructions: settings.instructions, tools: true }),
    [settings.instructions],
  );
  /** AS-01: a tool call needs a model that takes tools and a user who turned the agent on. */
  const activeToolNames = activeTools(agentSettings);
  const poolToolsAllowed = selectedKey?.pool?.permissions.tools !== false;
  const toolsReady =
    activeToolNames.length > 0 &&
    poolToolsAllowed &&
    manifest.abilities.tools &&
    manifest.wireFormat === "openai-chat";

  /** CO-02: the day budget, the warning and the stop. */
  const budget = budgetState(spend.spentToday, settings.dailyBudgetUsd, spend.todayPricingKnown);
  const budgetStop = budget.level === "blocked" && !overBudget;
  const storageBlocked = spend.storageFailed && budget.limitUsd !== null;

  const filteredThreads = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (needle.length === 0) {
      return threads;
    }
    return threads.filter(
      (thread) =>
        thread.title.toLowerCase().includes(needle) ||
        threadPreview(thread).toLowerCase().includes(needle) ||
        thread.messages.some((message) =>
          (message.display ?? message.content).toLowerCase().includes(needle),
        ),
    );
  }, [threads, search]);

  const baseTitle = activeThread?.title;
  const chatTitle =
    baseTitle !== undefined && baseTitle !== "New chat"
      ? baseTitle
      : messages[0] !== undefined
        ? titleFrom(messages[0].display ?? messages[0].content)
        : "New chat";

  const lastTools = useMemo(
    () => messages.findLast((message) => message.role === "assistant" && message.tools !== undefined)?.tools ?? [],
    [messages],
  );

  const contextUsed = useMemo(() => {
    const message = messages.findLast(
      (item) => item.role === "assistant" && item.inputTokens !== undefined,
    );
    return (message?.inputTokens ?? 0) + (message?.outputTokens ?? 0);
  }, [messages]);

  /** UX-06: the details drawer keeps focus, closes with Escape and returns focus. */
  useEffect(() => {
    if (!detailsOpen) {
      return;
    }
    const panel = detailsPanelRef.current;
    const closeButton = panel?.querySelector<HTMLButtonElement>(".ws-inspector-head button");
    closeButton?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDetailsOpen(false);
        detailsButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || panel === null) {
        return;
      }
      const nodes = panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (nodes.length === 0) {
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (first === undefined || last === undefined) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailsOpen]);

  const blockReason = ((): string | null => {
    if (session === null) {
      return "Sign in to start.";
    }
    if (!can(role, "chat.send")) {
      return "Your role cannot send prompts. Ask an owner to change your role.";
    }
    if (budgetStop) {
      return budgetMessage(budget) ?? "The daily budget is spent.";
    }
    if (storageBlocked) {
      return "keyrig cannot save the spend record. Free some browser storage, then try again.";
    }
    if (needsKey && providerKeys.length === 0) {
      return `Add a key for ${manifest.displayName}.`;
    }
    if (selectedKey?.providerId === POOL_PROVIDER_ID) {
      const pool = selectedKey.pool;
      if (pool?.enabled === false) {
        return "This super key is off. Turn it on in the Super keys tab.";
      }
      if ((pool?.members.length ?? 0) === 0) {
        return "Add a member key to this super key.";
      }
      const poolExpiry = pool?.permissions.expiresAt;
      if (poolExpiry !== null && poolExpiry !== undefined && Date.parse(poolExpiry) <= Date.now()) {
        return "This super key has expired. Change its expiry date.";
      }
    }
    if (
      manifest.accountIdBaseUrl !== undefined &&
      (selectedKey?.projectId?.trim().length ?? 0) === 0
    ) {
      return `Add the ${manifest.accountIdLabel ?? "account ID"} to the ${manifest.displayName} key.`;
    }
    if (modelId.trim().length === 0) {
      return "Choose a model.";
    }
    if (customBaseBlocked) {
      return baseUrlCheck?.warning ?? "The base URL is not allowed.";
    }
    return baseUrlCheck?.warning ?? null;
  })();

  const canSend =
    session !== null &&
    can(role, "chat.send") &&
    !budgetStop &&
    !storageBlocked &&
    (!needsKey || (providerKeys.length > 0 && keyId.length > 0)) &&
    (manifest.accountIdBaseUrl === undefined || (selectedKey?.projectId?.trim().length ?? 0) > 0) &&
    modelId.trim().length > 0 &&
    !customBaseBlocked &&
    !streaming;

  const { send, stop, decideApproval, onErrorAction, runArena } = useChatTurns({
    session,
    storage,
    role,
    manifests: enabledManifests,
    needsKey,
    selectedKey,
    keys: providerKeys,
    onKeyChange: setKeyId,
    manifest,
    modelId,
    providerId,
    pricing,
    effectiveBaseUrl,
    catalog,
    bus: spend.bus,
    systemPromptText,
    workspace,
    connections,
    agentSettings,
    messages,
    files,
    toolsReady,
    setMessages,
    setKeys,
    setStreaming,
    setApproval,
    abortRef,
    approvalRef,
    refreshFiles,
    onOpenKeys: () => navigate("/app/settings/keys"),
    onOpenRoute: () => setRouteOpen(true),
  });

  const runArenaTurn = async (
    prompt: string,
    chosen: string[],
    signal?: AbortSignal,
  ): Promise<ArenaResult[]> => {
    const results = await runArena(prompt, chosen, signal);
    setArenaRun({ prompt, at: new Date().toISOString(), results });
    return results;
  };

  const pickArenaAnswer = (prompt: string, result: ArenaResult): void => {
    const at = new Date().toISOString();
    setMessages([
      { id: newId(), role: "user", content: prompt, at },
      {
        id: newId(),
        role: "assistant",
        content: result.text,
        at,
        model: result.model,
        providerId,
        ...(selectedKey ? { keyLabel: selectedKey.label } : {}),
        costUsd: result.costUsd,
        pricingKnown: result.pricingKnown,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        stopReason: "complete",
      },
    ]);
    setModelId(result.model);
    setView("chat");
  };

  const enterSession = (account: SignedInAccount): void => {
    const deviceKeys = account.vault.listKeys();
    const store = accountStorage(storage, account.username);

    setSession(account);
    setLockedNotice(null);
    setKeys(deviceKeys);
    setRole(ensureAccountRole({ storage }, account.username));
    setAccounts(listAccounts(storage));
    setAssignments(readAssignments({ storage }));
    setRoleError(null);
    loadAccount(account.username);
    restoreRoute(account.username, deviceKeys);
    spend.beginSession();
    setOverBudget(false);
    if (route === "/app/settings" || route.startsWith("/app/settings/")) {
      navigate(route);
    } else {
      navigate("/app");
    }
    setConnections(readConnections(store));
    setApproval(null);
    setFiles(new Workspace({ storage: store }).files());
  };

  const handleSignUp = async (username: string, password: string): Promise<void> => {
    enterSession(await signUp({ storage, username, password }));
  };

  const handleSignIn = async (username: string, password: string): Promise<void> => {
    enterSession(await signIn({ storage, username, password }));
  };

  const handleImport = async (password: string, file: unknown): Promise<void> => {
    enterSession(await importVault({ storage, password, file }));
  };

  const refreshKeys = (): void => {
    setKeys(session ? session.vault.listKeys() : []);
  };

  /** Sign-out locks the vault, drops the decrypted keys from memory and stops any stream. */
  const signOut = (): void => {
    abortRef.current?.abort();
    session?.vault.lock();
    setSession(null);
    setKeys([]);
    setRole(null);
    setAccounts([]);
    setAssignments([]);
    setRoleError(null);
    setDetailsOpen(false);
    clearThreads();
    setOverBudget(false);
    setKeyId("");
    setConnections(null);
    setApproval(null);
    setFiles([]);
    setRouteOpen(false);
    spend.endSession();
  };

  const lockForIdle = (): void => {
    setLockedNotice("keyrig locked the key vault after a period of no activity. Sign in again to unlock it.");
    signOut();
  };

  /** B8: another tab wrote the vault, so this tab must not write its old copy. */
  useEffect(() => {
    if (session === null) {
      return;
    }
    const raw = accountVaultStorageKeys(session.username);
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== raw.vault && event.key !== raw.generation) {
        return;
      }
      session.vault.lock();
      setLockedNotice("Another tab changed the key vault. Sign in again to read the newest keys.");
      signOut();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [session]);

  /** B8 #4: lock after idle time and after the tab stays hidden. */
  useEffect(() => {
    if (session === null) {
      return;
    }
    lastActivityRef.current = Date.now();
    hiddenAtRef.current = document.hidden ? Date.now() : null;
    const check = (): void => {
      if (
        shouldAutoLock({
          now: Date.now(),
          lastActivity: lastActivityRef.current,
          hiddenAt: hiddenAtRef.current,
          autoLockMinutes: settings.autoLockMinutes,
          lockOnHiddenMinutes: settings.lockOnHiddenMinutes,
        })
      ) {
        lockForIdle();
      }
    };
    const markActivity = (): void => {
      lastActivityRef.current = Date.now();
    };
    const onVisibility = (): void => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (
        shouldAutoLock({
          now: Date.now(),
          lastActivity: lastActivityRef.current,
          hiddenAt,
          autoLockMinutes: settings.autoLockMinutes,
          lockOnHiddenMinutes: settings.lockOnHiddenMinutes,
        })
      ) {
        lockForIdle();
      }
    };
    const timer = window.setInterval(check, 15_000);
    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [session, settings.autoLockMinutes, settings.lockOnHiddenMinutes]);

  /** AC-04: only an account with the roles.assign key changes a role. */
  const changeRole = (target: string, next: RoleId): void => {
    if (!session) {
      return;
    }
    try {
      setAssignments(assignRole({ storage, actor: session.username, target, role: next }));
      setRoleError(null);
    } catch (caught) {
      setRoleError(safeError(caught).message);
    }
  };

  /** Item 7: one chat leaves as a file. The file holds no key secret. */
  const exportThread = (): void => {
    const thread = threadForExport();
    if (thread === null) {
      return;
    }
    downloadText(`${fileSafeName(thread.title)}.md`, threadToMarkdown(thread));
  };

  /** Item 15: the facts of the chat as one shareable card. */
  const shareReceipt = (): void => {
    const thread = threadForExport();
    if (thread === null) {
      return;
    }
    downloadText(`${fileSafeName(thread.title)}-receipt.svg`, threadReceiptSvg(thread), "image/svg+xml");
  };

  if (session === null) {
    return (
      <>
        {lockedNotice !== null ? (
          <div className="ws-warn" role="status">
            <Icon name="alert" size={12} />
            {lockedNotice}
          </div>
        ) : null}
        <SignedOutStage onSignUp={handleSignUp} onSignIn={handleSignIn} onImport={handleImport} />
      </>
    );
  }

  return (
    <div className="ws">
      <div className="ws-body">
        <ThreadRail
          username={session.username}
          role={role}
          view={view}
          threads={filteredThreads}
          activeId={activeId}
          search={search}
          onSearch={setSearch}
          onNewChat={newChat}
          onOpenThread={openThread}
          onDeleteThread={deleteThread}
          budget={budget}
          budgetStop={budgetStop}
          atCap={atThreadCap(threads)}
          onContinue={() => setOverBudget(true)}
          onSignOut={signOut}
        />

        <main className="ws-main">
          {view === "settings" ? (
            <SettingsScreen
              section={settingsSection}
              onSection={(next) => navigate(`/app/settings/${next}`)}
              username={session.username}
              role={role}
              vault={session.vault}
              keys={keys}
              manifests={enabledManifests}
              canManageKeys={can(role, "keys.manage")}
              canAssignRoles={role !== null && can(role, "roles.assign")}
              onKeysChanged={refreshKeys}
              connections={connections}
              store={accountStore}
              onConnectionsChanged={setConnections}
              accounts={accounts}
              assignments={assignments}
              roleError={roleError}
              onAssign={changeRole}
              onSignOut={signOut}
            />
          ) : null}

          {view === "home" ? (
            <Dashboard
              username={session.username}
              displayName={settings.displayName}
              role={role}
              keys={keys}
              agentSettings={agentSettings}
              threads={threads}
              spendDays={spend.spendDays}
              onNewChat={newChat}
              onOpenThread={openThread}
              onOpenArena={() => setView("arena")}
              onOpenKeys={() => navigate("/app/settings/keys")}
            />
          ) : null}

          {view === "chat" || view === "arena" ? (
            <div className="ws-head">
              <div className="ws-head-title">
                <span className="eyebrow">{view === "chat" ? "Thread" : "Comparison"}</span>
                <h1>{view === "chat" ? chatTitle : "Model arena"}</h1>
              </div>
              <div className="ws-head-actions">
                <span className={`chip ${toolsReady ? "chip--cyan" : "chip--plain"}`}>
                  <Icon name="bolt" size={10} />
                  {toolsReady ? `${activeToolNames.length} tools` : "tools off"}
                </span>
                <button
                  type="button"
                  className="ws-route"
                  aria-expanded={routeOpen}
                  aria-label="Provider and model"
                  onClick={() => setRouteOpen((value) => !value)}
                >
                  <span className="ws-route-model">{modelId || "No model"}</span>
                  <span className="ws-route-provider">{manifest.displayName}</span>
                  <Icon name="chevron" size={12} />
                </button>
                {view === "chat" ? (
                  <>
                    <button
                      ref={detailsButtonRef}
                      type="button"
                      className="btn btn--ghost btn--sm"
                      aria-expanded={detailsOpen}
                      onClick={() => setDetailsOpen((open) => !open)}
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Export this chat as Markdown"
                      title="Export this chat"
                      disabled={messages.length === 0}
                      onClick={exportThread}
                    >
                      <Icon name="download" size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Download the receipt card"
                      title="Receipt card"
                      disabled={messages.length === 0}
                      onClick={shareReceipt}
                    >
                      <Icon name="share" size={15} />
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}

          {(view === "chat" || view === "arena") && routeOpen ? (
            <RoutePopover
              onClose={() => setRouteOpen(false)}
              manifests={enabledManifests}
              manifest={manifest}
              providerId={providerId}
              onProviderChange={changeProvider}
              modelId={modelId}
              onModelChange={setModelId}
              models={models}
              catalogModel={catalogModel}
              keyId={keyId}
              keys={providerKeys}
              onKeyChange={setKeyId}
              baseUrl={baseUrl}
              onBaseUrlChange={setBaseUrl}
              baseUrlCheck={baseUrlCheck}
              catalogSource={catalogSource}
              canRoute={can(role, "route.manage")}
              providerModels={providerModels}
              modelsBusy={modelsBusy}
              modelsError={modelsError}
              onReloadModels={reloadModels}
            />
          ) : null}

          {(view === "chat" || view === "arena") && catalogWarning !== null ? (
            <div className="ws-warn" role="status">
              <Icon name="alert" size={12} />
              {catalogWarning}
            </div>
          ) : null}

          {view === "chat" && atMessageCap(messages) ? (
            <div className="ws-warn" role="status">
              <Icon name="alert" size={12} />
              This chat holds {MAX_THREADS_MESSAGES} messages. Only the newest {MAX_THREADS_MESSAGES} are saved.
              Export the chat to keep the full record.
            </div>
          ) : null}

          {view === "chat" ? (
            <ChatPanel
              messages={messages}
              streaming={streaming}
              canSend={canSend}
              blockReason={blockReason}
              {...(storageBlocked ? { onRetryBlock: spend.retryStorage } : {})}
              onSend={send}
              onStop={stop}
              onErrorAction={onErrorAction}
              files={files}
              contextUsed={contextUsed}
              contextLimit={catalogModel?.contextLimit ?? null}
              priceIn={pricing?.input ?? null}
              approval={approval}
              onDecision={decideApproval}
            />
          ) : view === "arena" ? (
            <ArenaPanel
              models={models}
              canRun={canSend && can(role, "arena.run")}
              blockReason={
                !can(role, "arena.run")
                  ? "Your role cannot run the arena. Ask an owner to change your role."
                  : blockReason
              }
              onRun={runArenaTurn}
              onPick={pickArenaAnswer}
              saved={arenaRun}
            />
          ) : null}
        </main>

        {detailsOpen && view === "chat" ? (
          <aside ref={detailsPanelRef} className="ws-inspector" aria-label="Chat details">
            <div className="ws-inspector-head">
              <h2>Details</h2>
              <button
                type="button"
                className="btn btn--quiet btn--sm"
                onClick={() => {
                  setDetailsOpen(false);
                  detailsButtonRef.current?.focus();
                }}
              >
                Close
              </button>
            </div>
            <Inspector
              tab={inspect}
              onTab={setInspect}
              providerName={manifest.displayName}
              wireFormat={manifest.wireFormat}
              endpoint={effectiveBaseUrl ?? manifest.baseUrl}
              modelId={modelId}
              keyLabel={selectedKey?.label ?? (needsKey ? null : "No key")}
              messageCount={messages.filter((message) => message.error === undefined).length}
              toolsOn={toolsReady}
              toolCount={activeToolNames.length}
              priceIn={pricing?.input ?? null}
              priceOut={pricing?.output ?? null}
              spent={budget.spentUsd}
              spendKnown={spend.todayPricingKnown}
              limit={budget.limitUsd}
              files={files}
              onRemoveFile={(path) => {
                workspace?.remove(path);
                refreshFiles();
              }}
              tools={lastTools}
              requests={spend.usage}
              days={spend.spendDays}
            />
          </aside>
        ) : null}
      </div>

      {pendingUndo !== null ? (
        <UndoDeleteBar title={pendingUndo.title} onUndo={undoLastDelete} onDismiss={dismissUndo} />
      ) : null}

    </div>
  );
}
