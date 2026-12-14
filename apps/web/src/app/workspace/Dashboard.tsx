import { useMemo, type ReactNode } from "react";
import type { KeyView, RoleId } from "@keyrig/core";
import { formatUsd } from "@keyrig/providers";
import { browserStorage } from "../../lib/browserStorage";
import {
  arenaRuns,
  greetingName,
  recentChats,
  weekCost,
  type WeekCost,
} from "../../lib/dashboard";
import { readStreak, streakSummary } from "../../lib/streak";
import { useSettings } from "../../stores/settings";
import type { StoredThread } from "../../stores/threads";
import type { SpendDay } from "../../stores/spendStore";
import type { AgentSettings } from "../../stores/toolSettings";
import { Icon } from "../../components/ui/Icon";

interface DashboardProps {
  username: string;
  displayName: string;
  role: RoleId | null;
  keys: KeyView[];
  agentSettings: AgentSettings;
  threads: StoredThread[];
  spendDays: SpendDay[];
  onNewChat: () => void;
  onOpenThread: (thread: StoredThread) => void;
  onOpenArena: () => void;
  onOpenKeys: () => void;
}

const DAY = 86_400_000;

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function timeAgo(iso: string | undefined): string {
  if (iso === undefined) {
    return "not used yet";
  }
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) {
    return "not used yet";
  }
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60_000));
  if (minutes < 1) {
    return "used just now";
  }
  if (minutes < 60) {
    return `used ${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `used ${hours} h ago`;
  }
  const days = Math.round(hours / 24);
  return `used ${days} ${days === 1 ? "day" : "days"} ago`;
}

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

function Card({
  title,
  value,
  label,
  detail,
  children,
  tone,
  action,
  valueClass,
}: {
  title: string;
  value: ReactNode;
  label: string;
  detail?: ReactNode | undefined;
  children?: ReactNode;
  tone?: "key" | "cost" | "error" | undefined;
  action?: { label: string; onClick: () => void } | undefined;
  valueClass?: string | undefined;
}) {
  return (
    <section className={`stat-card${tone === undefined ? "" : ` stat-card--${tone}`}`} aria-label={title}>
      <h2>{title}</h2>
      <strong className={`stat-value${valueClass === undefined ? "" : ` ${valueClass}`}`}>{value}</strong>
      <span className="stat-label">{label}</span>
      {detail === undefined ? null : <span className="stat-detail">{detail}</span>}
      {children}
      {action === undefined ? null : (
        <button
          type="button"
          className={`text-link stat-action${tone === "key" ? " stat-action--key" : ""}`}
          onClick={action.onClick}
        >
          {action.label}
          <Icon name="arrow" size={12} />
        </button>
      )}
    </section>
  );
}

function Trend({ now, before, unit }: { now: number; before: number; unit: string }) {
  if (now === 0 && before === 0) {
    return <span>No data yet.</span>;
  }
  if (before === 0) {
    return <span>No earlier data.</span>;
  }
  const delta = Math.round(((now - before) / before) * 100);
  const sign = delta > 0 ? "+" : "";
  return (
    <span>
      {sign}
      {delta}% {unit} vs the 7 days before
    </span>
  );
}

/** The dashboard. Every number comes from this browser. No data means an empty state (PR-05). */
export function Dashboard({
  username,
  displayName,
  role,
  keys,
  threads,
  spendDays,
  onNewChat,
  onOpenThread,
  onOpenArena,
  onOpenKeys,
}: DashboardProps) {
  const settings = useSettings();
  const now = new Date();
  const week = useMemo(() => weekCost(spendDays, now), [spendDays, now]);
  const streak = useMemo(() => streakSummary(readStreak(browserStorage())), [threads]);
  const recent = useMemo(() => recentChats(threads, 3), [threads]);
  const arenas = useMemo(() => arenaRuns(threads, 1), [threads]);

  const todayKey = dayKey(now);
  const today = spendDays.find((entry) => entry.day === todayKey);
  const todayUsd = today?.usd ?? 0;
  const limit = settings.dailyBudgetUsd;
  const ratio = limit === null || limit <= 0 ? null : Math.min(1, todayUsd / limit);

  const answers = useMemo(
    () =>
      threads
        .flatMap((thread) => thread.messages.map((message) => ({ thread, message })))
        .filter((row) => row.message.role === "assistant" && row.message.error === undefined),
    [threads],
  );
  const tokens = answers.reduce(
    (sum, row) => sum + (row.message.inputTokens ?? 0) + (row.message.outputTokens ?? 0),
    0,
  );
  const weekAnswers = answers.filter((row) => Date.parse(row.message.at) >= now.getTime() - 7 * DAY);
  const beforeAnswers = answers.filter((row) => {
    const at = Date.parse(row.message.at);
    return at >= now.getTime() - 14 * DAY && at < now.getTime() - 7 * DAY;
  });
  const errors = useMemo(
    () =>
      threads
        .flatMap((thread) => thread.messages.map((message) => ({ thread, message })))
        .filter(
          (row) =>
            row.message.error !== undefined &&
            Date.parse(row.message.at) >= now.getTime() - 7 * DAY,
        ),
    [threads, now],
  );
  const lastError = errors.sort((a, b) => (a.message.at < b.message.at ? 1 : -1))[0];

  const weekBefore = useMemo((): WeekCost => {
    const days: SpendDay[] = [];
    for (let index = 13; index >= 7; index -= 1) {
      const key = dayKey(new Date(now.getTime() - index * DAY));
      const entry = spendDays.find((day) => day.day === key);
      days.push(entry ?? { day: key, usd: 0, pricingKnown: true });
    }
    return {
      totalUsd: Math.round(days.reduce((sum, day) => sum + day.usd, 0) * 10_000) / 10_000,
      days,
      pricingKnown: days.every((day) => day.pricingKnown),
      estimated: true,
    };
  }, [spendDays, now]);

  const newestKey = keys
    .filter((key) => key.lastUsedAt !== undefined)
    .sort((left, right) => ((left.lastUsedAt ?? "") < (right.lastUsedAt ?? "") ? 1 : -1))[0];
  const weekMax = Math.max(...week.days.map((day) => day.usd), 0.0001);
  const arena = arenas[0];
  const dateText = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(now);

  return (
    <div className="dash">
      <header className="dash-page-head">
        <div>
          <span className="eyebrow">Home</span>
          <h1>
            {greeting(now)}, {greetingName(displayName, username)}
          </h1>
          <p>
            {dateText} · {role === null ? "No role set" : `Role: ${role}`} · All data stays in this browser.
          </p>
        </div>
        <button type="button" className="btn btn--primary btn--sm dash-action" onClick={onNewChat}>
          <Icon name="plus" size={13} />
          New chat
        </button>
      </header>

      <div className="dash-grid">
        <Card
          title="Keys saved"
          value={keys.length}
          label={keys.length === 1 ? "key saved" : "keys saved"}
          detail={keys.length === 0 ? "The vault is unlocked. No key is saved." : timeAgo(newestKey?.lastUsedAt)}
          tone="key"
          action={{ label: keys.length === 0 ? "Add a key" : "Manage keys", onClick: onOpenKeys }}
        />

        <Card
          title="Cost this week"
          value={week.pricingKnown ? formatUsd(week.totalUsd) : "unknown"}
          valueClass={week.pricingKnown ? undefined : "stat-value--text"}
          label={week.pricingKnown ? "this week · estimated" : "this week · price unknown"}
          detail={
            week.pricingKnown ? (
              <Trend now={week.totalUsd} before={weekBefore.totalUsd} unit="cost" />
            ) : (
              "Some prices are unknown."
            )
          }
          tone="cost"
        >
          <div className="stat-bars" role="img" aria-label="Daily cost for the last seven days">
            {week.days.map((day) => (
              <span
                key={day.day}
                className="stat-bar"
                style={{ height: `${Math.max(4, Math.round((day.usd / weekMax) * 100))}%` }}
                title={`${day.day}: ${formatUsd(day.usd, day.pricingKnown)}`}
              />
            ))}
          </div>
        </Card>

        <Card
          title="Answers"
          value={answers.length}
          label="saved answers"
          detail={`${tokens.toLocaleString()} tokens`}
        >
          <span className="stat-detail">
            <Trend now={weekAnswers.length} before={beforeAnswers.length} unit="answers" />
          </span>
        </Card>

        <Card
          title="Today"
          value={(today?.pricingKnown ?? true) ? formatUsd(todayUsd) : "unknown"}
          valueClass={(today?.pricingKnown ?? true) ? undefined : "stat-value--text"}
          label={
            (today?.pricingKnown ?? true)
              ? limit === null
                ? "no daily limit"
                : `of ${formatUsd(limit)}`
              : "price unknown"
          }
          detail={
            !(today?.pricingKnown ?? true)
              ? "The provider did not report a price."
              : ratio === null
                ? "Set a daily limit in Settings."
                : `${Math.round(ratio * 100)}% of today's budget`
          }
        >
          {ratio === null || !(today?.pricingKnown ?? true) ? null : (
            <div className="stat-meter" role="img" aria-label={`${Math.round(ratio * 100)} percent of the daily budget`}>
              <span style={{ width: `${Math.round(ratio * 100)}%` }} />
            </div>
          )}
        </Card>

        <Card
          title="Recent chats"
          value={recent.length}
          label="recent chats"
          detail={recent.length === 0 ? "No chat yet." : undefined}
          action={recent.length === 0 ? { label: "Start a chat", onClick: onNewChat } : undefined}
        >
          {recent.length === 0 ? null : (
            <ul className="stat-list">
              {recent.map((chat) => {
                const thread = threads.find((item) => item.id === chat.id);
                const last = thread?.messages.findLast((message) => message.role === "assistant");
                return (
                  <li key={chat.id}>
                    <button type="button" onClick={() => thread !== undefined && onOpenThread(thread)}>
                      <span>{chat.title}</span>
                      <small>
                        {last?.model ?? "No model"} · {last?.keyLabel ?? "no key"}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card
          title="Arena"
          value={arena?.models.length ?? 0}
          label="models compared"
          detail={arena === undefined ? "No arena run yet." : arena.prompt}
          action={{ label: arena === undefined ? "Open the Arena" : "Run again", onClick: onOpenArena }}
        >
          {arena === undefined ? null : (
            <span className="stat-detail">
              {arena.models.join(" · ")} · {formatUsd(arena.costUsd, arena.pricingKnown)}
            </span>
          )}
        </Card>

        <Card
          title="Errors"
          value={errors.length}
          label="errors this week"
          detail={
            lastError?.message.error === undefined
              ? "No errors this week."
              : `${lastError.message.error.code} · ${timeAgo(lastError.message.at)}`
          }
          tone={errors.length > 0 ? "error" : undefined}
          action={
            lastError === undefined
              ? undefined
              : { label: "Open chat", onClick: () => onOpenThread(lastError.thread) }
          }
        />

        <Card
          title="Streak"
          value={streak.current}
          label="day streak"
          detail={`Best ${streak.best} ${streak.best === 1 ? "day" : "days"}`}
        />
      </div>

      <footer className="dash-foot">
        <span>Local only · Telemetry off</span>
        <span>Updated {new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(now)}</span>
      </footer>
    </div>
  );
}
