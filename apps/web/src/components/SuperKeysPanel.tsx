import { useState } from "react";
import { isKeyrigError, type KeyrigErrorJSON } from "@keyrig/shared";
import {
  POOL_PROVIDER_ID,
  ROLE_IDS,
  ROLE_LABELS,
  checkPoolBaseUrl,
  isSuperKeyConfig,
  preservedMemberModels,
  type KeyVault,
  type KeyView,
  type PoolStrategy,
  type RoleId,
  type SuperKeyConfig,
} from "@keyrig/core";
import type { ProviderManifest } from "@keyrig/providers";
import { Icon } from "./ui/Icon";

interface SuperKeysPanelProps {
  vault: KeyVault;
  keys: KeyView[];
  manifests: readonly ProviderManifest[];
  onChanged: () => void;
  canManage: boolean;
}

function safeError(error: unknown): KeyrigErrorJSON {
  if (isKeyrigError(error)) {
    return error.toJSON();
  }
  return {
    code: "unknown",
    category: "server",
    message: "keyrig hit an unexpected error. Try again.",
    retryable: true,
    remediation: { action: "retry" },
    details: {},
  };
}

function uniqueModels(value: string): string[] {
  return [...new Set(value.split(/[\n,]+/).map((item) => item.trim()).filter((item) => item.length > 0))];
}

function money(value: string): number | null {
  const text = value.trim();
  if (text.length === 0) {
    return null;
  }
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) / 100 : Number.NaN;
}

function count(value: string): number | null {
  const text = value.trim();
  if (text.length === 0) {
    return null;
  }
  const number = Number(text);
  return Number.isInteger(number) && number >= 0 ? number : Number.NaN;
}

function expiry(value: string): string | null {
  return value.trim().length === 0 ? null : new Date(`${value.trim()}T23:59:59.999Z`).toISOString();
}

function strategyLabel(value: PoolStrategy): string {
  return value === "priority" ? "Priority" : value === "balanced" ? "Balanced" : "Cheapest";
}

/**
 * The super key editor.
 *
 * A super key holds saved keys. It carries its own permissions. The record is
 * in the encrypted vault and the browser routes each request. No server holds
 * a key.
 */
export function SuperKeysPanel({
  vault,
  keys,
  manifests,
  onChanged,
  canManage,
}: SuperKeysPanelProps) {
  const [error, setError] = useState<KeyrigErrorJSON | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [strategy, setStrategy] = useState<PoolStrategy>("priority");
  const [enabled, setEnabled] = useState(true);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [memberBaseUrls, setMemberBaseUrls] = useState<Record<string, string>>({});
  const [providerIds, setProviderIds] = useState<string[]>([]);
  const [modelText, setModelText] = useState("");
  const [allowTools, setAllowTools] = useState(true);
  const [allowVision, setAllowVision] = useState(true);
  const [dailyCost, setDailyCost] = useState("");
  const [dailyRequests, setDailyRequests] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [roles, setRoles] = useState<RoleId[]>([]);

  const pools = keys.filter((key) => key.providerId === POOL_PROVIDER_ID);
  const normalKeys = keys.filter((key) => key.providerId !== POOL_PROVIDER_ID);
  const normalManifests = manifests.filter((manifest) => manifest.id !== POOL_PROVIDER_ID);
  const providerOptions = [...new Set(normalKeys.map((key) => key.providerId))].sort((left, right) =>
    left.localeCompare(right),
  );

  const memberKey = (id: string): KeyView | undefined => normalKeys.find((key) => key.id === id);
  const memberManifest = (providerId: string): ProviderManifest | undefined =>
    normalManifests.find((manifest) => manifest.id === providerId);
  const providerName = (id: string): string => memberManifest(id)?.displayName ?? id;

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await task();
      onChanged();
    } catch (caught) {
      setError(safeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const reset = (): void => {
    setEditingId(null);
    setLabel("");
    setStrategy("priority");
    setEnabled(true);
    setMemberIds([]);
    setMemberBaseUrls({});
    setProviderIds([]);
    setModelText("");
    setAllowTools(true);
    setAllowVision(true);
    setDailyCost("");
    setDailyRequests("");
    setExpiryDate("");
    setRoles([]);
  };

  const startEdit = (pool: KeyView): void => {
    const config = pool.pool;
    if (!isSuperKeyConfig(config)) {
      return;
    }
    setEditingId(pool.id);
    setLabel(pool.label);
    setStrategy(config.strategy);
    setEnabled(config.enabled);
    setMemberIds(config.members.map((member) => member.keyId));
    const savedBaseUrls: Record<string, string> = {};
    for (const member of config.members) {
      if (member.baseUrl !== undefined) {
        savedBaseUrls[member.keyId] = member.baseUrl;
      }
    }
    setMemberBaseUrls(savedBaseUrls);
    setProviderIds(config.permissions.providerIds);
    setModelText(config.permissions.modelIds.join(", "));
    setAllowTools(config.permissions.tools);
    setAllowVision(config.permissions.vision);
    setDailyCost(
      config.permissions.dailyCostUsd === null ? "" : String(config.permissions.dailyCostUsd),
    );
    setDailyRequests(
      config.permissions.dailyRequests === null ? "" : String(config.permissions.dailyRequests),
    );
    setExpiryDate(config.permissions.expiresAt?.slice(0, 10) ?? "");
    setRoles(config.permissions.roles);
  };

  const save = (): Promise<void> => {
    if (!canManage) {
      return Promise.resolve();
    }
    const cost = money(dailyCost);
    const requests = count(dailyRequests);
    if ((cost !== null && Number.isNaN(cost)) || (requests !== null && Number.isNaN(requests))) {
      setError({
        code: "invalid_pool_limit",
        category: "invalid_request",
        message: "Use a number of 0 or more for each limit.",
        retryable: false,
        remediation: { action: "check_settings" },
        details: {},
      });
      return Promise.resolve();
    }
    const baseUrls: Record<string, string> = {};
    for (const id of memberIds) {
      const key = memberKey(id);
      const rawBaseUrl = memberBaseUrls[id]?.trim() ?? "";
      if (
        key === undefined ||
        rawBaseUrl.length === 0 ||
        memberManifest(key.providerId)?.supportsCustomBaseUrl !== true
      ) {
        continue;
      }
      const baseCheck = checkPoolBaseUrl(rawBaseUrl);
      if (!baseCheck.allowed) {
        setError({
          code: "invalid_pool_base_url",
          category: "invalid_request",
          message: `${baseCheck.warning ?? "The base URL is not allowed."} Fix the address, then save again.`,
          retryable: false,
          remediation: { action: "check_settings" },
          details: {},
        });
        return Promise.resolve();
      }
      baseUrls[id] = rawBaseUrl;
    }
    const previousMembers =
      editingId === null
        ? undefined
        : pools.find((pool) => pool.id === editingId)?.pool?.members;
    const members = memberIds.flatMap((id, index) => {
      const key = memberKey(id);
      if (key === undefined) {
        return [];
      }
      const baseUrl = baseUrls[id];
      return [
        {
          keyId: key.id,
          providerId: key.providerId,
          priority: index,
          models: preservedMemberModels(previousMembers, key.id),
          ...(baseUrl !== undefined ? { baseUrl } : {}),
        },
      ];
    });
    if (members.length === 0) {
      setError({
        code: "pool_needs_member",
        category: "invalid_request",
        message: "Add at least one saved key to the super key.",
        retryable: false,
        remediation: { action: "check_settings" },
        details: {},
      });
      return Promise.resolve();
    }
    const config: SuperKeyConfig = {
      enabled,
      strategy,
      members,
      permissions: {
        providerIds,
        modelIds: uniqueModels(modelText),
        tools: allowTools,
        vision: allowVision,
        dailyCostUsd: cost,
        dailyRequests: requests,
        expiresAt: expiry(expiryDate),
        roles,
      },
    };
    return run(async () => {
      if (editingId === null) {
        await vault.addSuperKey({ label, config });
      } else {
        await vault.updateSuperKey(editingId, { label, config });
      }
      reset();
    });
  };

  const toggleMember = (id: string): void => {
    setMemberIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const moveMember = (index: number, direction: -1 | 1): void => {
    setMemberIds((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) {
        return current;
      }
      [next[index], next[target]] = [next[target] as string, next[index] as string];
      return next;
    });
  };

  return (
    <section className="panel" aria-labelledby="super-keys-title">
      <div className="panel-head">
        <div className="panel-title">
          <span className="eyebrow eyebrow--amber">One route</span>
          <h2 id="super-keys-title">Super keys</h2>
        </div>
        <span className="state-pill" data-state={pools.length > 0 ? "unlocked" : "locked"}>
          {pools.length} {pools.length === 1 ? "KEY" : "KEYS"}
        </span>
      </div>

      <p className="hint">
        A super key groups saved keys. The browser sends each request to one member. It uses the
        member key that you saved. No server holds a key.
      </p>

      {pools.length === 0 ? (
        <p className="key-empty">No super key yet. Add one below.</p>
      ) : (
        <ul className="key-list">
          {pools.map((pool) => {
            const config = pool.pool;
            const memberCount = config?.members.length ?? 0;
            return (
              <li key={pool.id} className="key-card">
                <div className="key-card-top">
                  <span className="key-glyph">
                    <Icon name="route" size={15} />
                  </span>
                  <div className="key-id">
                    <div className="key-name">
                      <strong>{pool.label}</strong>
                      <span className="key-mask">{config?.enabled === false ? "OFF" : "ON"}</span>
                    </div>
                    <div className="key-provider">
                      {memberCount} {memberCount === 1 ? "member" : "members"} ·{" "}
                      {config ? strategyLabel(config.strategy) : "Priority"}
                    </div>
                  </div>
                </div>
                <div className="key-meta">
                  <span>
                    {config?.permissions.modelIds.length === 0
                      ? "All models"
                      : `${config?.permissions.modelIds.length ?? 0} models`}
                  </span>
                  <span>{config?.permissions.tools === false ? "No tools" : "Tools on"}</span>
                  <span>{config?.permissions.vision === false ? "No images" : "Images on"}</span>
                  {config?.permissions.expiresAt ? (
                    <span>Ends {new Date(config.permissions.expiresAt).toLocaleDateString()}</span>
                  ) : null}
                </div>
                <div className="key-actions">
                  <button
                    type="button"
                    className="btn btn--quiet btn--sm"
                    disabled={!canManage || busy}
                    onClick={() => startEdit(pool)}
                  >
                    <Icon name="settings" size={12} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn--quiet btn--sm"
                    data-fx="off"
                    disabled={!canManage || busy}
                    onClick={() => {
                      if (!canManage) {
                        return;
                      }
                      if (!window.confirm(`Delete the super key ${pool.label}? Its member keys stay.`)) {
                        return;
                      }
                      void run(async () => {
                        await vault.deleteKey(pool.id);
                        if (editingId === pool.id) {
                          reset();
                        }
                      });
                    }}
                  >
                    <Icon name="trash" size={12} />
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="add-key">
        <div className="add-key-head">
          <h3>{editingId === null ? "Add a super key" : "Edit the super key"}</h3>
          {editingId !== null ? (
            <button type="button" className="btn btn--quiet btn--sm" onClick={reset}>
              Cancel
            </button>
          ) : null}
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="pool-label">Label</label>
            <input
              id="pool-label"
              className="input"
              disabled={!canManage || busy}
              value={label}
              placeholder="For example: my best route"
              onChange={(event) => setLabel(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pool-strategy">Order</label>
            <select
              id="pool-strategy"
              className="select"
              disabled={!canManage || busy}
              value={strategy}
              onChange={(event) => setStrategy(event.target.value as PoolStrategy)}
            >
              <option value="priority">Priority</option>
              <option value="balanced">Balanced</option>
              <option value="cheapest">Cheapest</option>
            </select>
          </div>
        </div>

        <div className="field">
          <label>Members</label>
          {normalKeys.length === 0 ? (
            <p className="hint">Add a provider key in the Keys tab first.</p>
          ) : (
            <ul className="key-list">
              {normalKeys.map((key) => {
                const index = memberIds.indexOf(key.id);
                const provider = memberManifest(key.providerId);
                const baseText = (memberBaseUrls[key.id] ?? "").trim();
                const baseCheck = baseText.length > 0 ? checkPoolBaseUrl(baseText) : null;
                return (
                  <li key={key.id} className="key-card">
                    <label className="key-card-top">
                      <input
                        type="checkbox"
                        checked={index !== -1}
                        disabled={!canManage || busy}
                        onChange={() => toggleMember(key.id)}
                      />
                      <span className="key-id">
                        <span className="key-name">
                          <strong>{key.label}</strong>{" "}
                          <span className="hint">{providerName(key.providerId)}</span>
                        </span>
                      </span>
                    </label>
                    {index !== -1 ? (
                      <>
                        <div className="key-actions">
                          <span className="key-mask">#{index + 1}</span>
                          <button
                            type="button"
                            className="btn btn--quiet btn--sm"
                            disabled={!canManage || busy || index === 0}
                            onClick={() => moveMember(index, -1)}
                            aria-label={`Move ${key.label} up`}
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            className="btn btn--quiet btn--sm"
                            disabled={!canManage || busy || index === memberIds.length - 1}
                            onClick={() => moveMember(index, 1)}
                            aria-label={`Move ${key.label} down`}
                          >
                            Down
                          </button>
                        </div>
                        {provider?.supportsCustomBaseUrl === true ? (
                          <div className="field">
                            <label htmlFor={`pool-base-${key.id}`}>Base URL</label>
                            <input
                              id={`pool-base-${key.id}`}
                              className="input mono"
                              disabled={!canManage || busy}
                              value={memberBaseUrls[key.id] ?? ""}
                              placeholder={provider.baseUrl}
                              onChange={(event) =>
                                setMemberBaseUrls((current) => ({
                                  ...current,
                                  [key.id]: event.target.value,
                                }))
                              }
                            />
                            <p className="hint">Empty uses the provider default address.</p>
                            {baseCheck?.allowed && baseCheck.warning !== null ? (
                              <p className="hint">{baseCheck.warning}</p>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="field">
          <label>Providers</label>
          <div className="btn-row">
            {providerOptions.map((id) => (
              <label key={id} className="chip chip--plain">
                <input
                  type="checkbox"
                  checked={providerIds.includes(id)}
                  disabled={!canManage || busy}
                  onChange={() =>
                    setProviderIds((current) =>
                      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
                    )
                  }
                />{" "}
                {providerName(id)}
              </label>
            ))}
          </div>
          <p className="hint">No selection means every member provider.</p>
        </div>

        <div className="field">
          <label htmlFor="pool-models">Models</label>
          <input
            id="pool-models"
            className="input mono"
            disabled={!canManage || busy}
            value={modelText}
            placeholder="All models, or gpt-5.4, claude-sonnet-4-5"
            onChange={(event) => setModelText(event.target.value)}
          />
          <p className="hint">Separate model names with a comma. No value means every model.</p>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="pool-cost">Daily cost limit (USD)</label>
            <input
              id="pool-cost"
              className="input"
              type="number"
              min="0"
              step="0.01"
              disabled={!canManage || busy}
              value={dailyCost}
              placeholder="No limit"
              onChange={(event) => setDailyCost(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pool-requests">Daily request limit</label>
            <input
              id="pool-requests"
              className="input"
              type="number"
              min="0"
              step="1"
              disabled={!canManage || busy}
              value={dailyRequests}
              placeholder="No limit"
              onChange={(event) => setDailyRequests(event.target.value)}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="pool-expiry">Expiry date</label>
            <input
              id="pool-expiry"
              className="input"
              type="date"
              disabled={!canManage || busy}
              value={expiryDate}
              onChange={(event) => setExpiryDate(event.target.value)}
            />
          </div>
          <div className="field">
            <label>Role access</label>
            <div className="btn-row">
              {ROLE_IDS.map((role) => (
                <label key={role} className="chip chip--plain">
                  <input
                    type="checkbox"
                    checked={roles.includes(role)}
                    disabled={!canManage || busy}
                    onChange={() =>
                      setRoles((current) =>
                        current.includes(role)
                          ? current.filter((item) => item !== role)
                          : [...current, role],
                      )
                    }
                  />{" "}
                  {ROLE_LABELS[role]}
                </label>
              ))}
            </div>
            <p className="hint">No selection means every role.</p>
          </div>
        </div>

        <div className="field-row">
          <label className="chip chip--plain">
            <input
              type="checkbox"
              checked={allowTools}
              disabled={!canManage || busy}
              onChange={() => setAllowTools((value) => !value)}
            />{" "}
            Allow tools
          </label>
          <label className="chip chip--plain">
            <input
              type="checkbox"
              checked={allowVision}
              disabled={!canManage || busy}
              onChange={() => setAllowVision((value) => !value)}
            />{" "}
            Allow images
          </label>
          <label className="chip chip--plain">
            <input
              type="checkbox"
              checked={enabled}
              disabled={!canManage || busy}
              onChange={() => setEnabled((value) => !value)}
            />{" "}
            Super key on
          </label>
        </div>

        {error ? <p className="inline-error callout">{error.message}</p> : null}
        {!canManage ? (
          <p className="hint">Your role cannot change keys. Ask an owner to change your role.</p>
        ) : null}
        <div className="btn-row">
          <button
            type="button"
            className="btn btn--primary btn--block"
            disabled={busy || !canManage || label.trim().length === 0 || memberIds.length === 0}
            onClick={() => void save()}
          >
            <Icon name="plus" size={15} />
            {editingId === null ? "Save the super key" : "Save the changes"}
          </button>
        </div>
        <p className="hint hint--mono">STORED IN THE ENCRYPTED VAULT. NO SECRET OF ITS OWN.</p>
      </div>
    </section>
  );
}
