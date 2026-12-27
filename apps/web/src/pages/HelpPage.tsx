import { useCallback, useEffect, useState } from "react";
import { SiteFooter, SiteHeader } from "../app/SiteChrome";
import { Link } from "../app/router";
import { Captcha } from "../components/Captcha";
import { Icon } from "../components/ui/Icon";
import { captchaNeededFor } from "../lib/captchaRule";
import {
  BUG_REPORT_TAGS,
  createBackendClient,
  isBackendOff,
  isSignedOut,
  type BackendAccount,
  type BugReportRow,
  type BugReportTag,
} from "../services/backendClient";

function messageOf(caught: unknown): string {
  return caught instanceof Error && caught.message.length > 0
    ? caught.message
    : "keyrig cannot finish that action.";
}

/**
 * D-07: the help section for bug reports.
 *
 * An owner or an admin reviews each report with a tag, in the same flow as a
 * feature request. The backend stores each report and its tag. The record holds
 * no key, chat, cost or streak (PR-05).
 */
export function HelpPage() {
  const [client] = useState(() => createBackendClient());
  const [mode, setMode] = useState<"loading" | "remote" | "off" | "error">("loading");
  const [rows, setRows] = useState<BugReportRow[]>([]);
  const [me, setMe] = useState<BackendAccount | null>(null);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaNonce, setCaptchaNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const needsCaptcha = captchaNeededFor(mode);

  const resetCaptcha = (): void => {
    setCaptchaToken("");
    setCaptchaNonce((value) => value + 1);
  };

  const load = useCallback(async (): Promise<void> => {
    setMode("loading");
    setError(null);
    try {
      const list = await client.listBugReports();
      setRows(list);
      setMode("remote");
      const account = await client.me().catch((caught: unknown) => {
        if (isSignedOut(caught)) {
          return null;
        }
        throw caught;
      });
      setMe(account);
    } catch (caught) {
      if (isBackendOff(caught)) {
        setRows([]);
        setMode("off");
        return;
      }
      setMode("error");
      setError(messageOf(caught));
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (): Promise<void> => {
    setError(null);
    setNote(null);
    if (mode !== "remote") {
      setError("The backend is off on this site. Turn on the backend in Settings, Profile.");
      return;
    }
    if (me === null) {
      setError("Sign in with the shared account in Settings, Profile to send a bug report.");
      return;
    }
    if (needsCaptcha && captchaToken.length === 0) {
      setError("Complete the captcha, then send again.");
      return;
    }
    const token = captchaToken;
    setBusy(true);
    try {
      await client.submitBugReport(title, detail, token);
      setTitle("");
      setDetail("");
      setNote("The bug report is on the shared site.");
      resetCaptcha();
      await load();
    } catch (caught) {
      resetCaptcha();
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  };

  const changeTag = async (id: string, tag: BugReportTag): Promise<void> => {
    setError(null);
    try {
      await client.setBugReportTag(id, tag, reasons[id] ?? "");
      await load();
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const canModerate = mode === "remote" && (me?.role === "owner" || me?.role === "admin");

  return (
    <div className="site">
      <SiteHeader />
      <main className="page-main requests-page">
        <header className="page-hero">
          <span className="eyebrow eyebrow--amber">Help</span>
          <h1>
            Report a bug. <span className="accent">Track the fix.</span>
          </h1>
          <p className="lead">
            One title, one detail. An owner or an admin reviews each report. keyrig sends no key, chat,
            cost or streak with a report (PR-05).
          </p>
        </header>

        {mode === "loading" ? <p className="hint">Reading the bug reports…</p> : null}

        {mode === "off" ? (
          <div className="settings-note">
            <strong>The backend is off on this site.</strong> Bug reports need the shared backend. Turn
            on the backend in Settings, Profile to send a report.
          </div>
        ) : null}

        {mode === "error" ? (
          <div className="inline-error callout" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : null}

        {error !== null && mode !== "error" ? (
          <p className="inline-error callout" role="alert">
            {error}
          </p>
        ) : null}
        {note ? (
          <p className="settings-note" role="status">
            {note}
          </p>
        ) : null}

        <section className="request-form" aria-labelledby="bug-report-form-title">
          <h2 id="bug-report-form-title">Send one bug report</h2>
          {mode === "remote" && me === null ? (
            <p className="hint">
              <Link to="/app/settings" className="text-link">
                Sign in with the shared account
              </Link>{" "}
              to send a bug report or review one.
            </p>
          ) : null}
          <div className="field">
            <label htmlFor="bug-report-title">Title</label>
            <input
              id="bug-report-title"
              className="input"
              maxLength={200}
              value={title}
              placeholder="Example: The export button stops on step 2"
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="bug-report-detail">Detail (optional)</label>
            <textarea
              id="bug-report-detail"
              className="textarea"
              rows={3}
              maxLength={2000}
              value={detail}
              placeholder="What happened? What did you expect?"
              onChange={(event) => setDetail(event.target.value)}
            />
          </div>
          {needsCaptcha ? (
            <div className="field">
              <span className="field-label">Captcha</span>
              <Captcha key={captchaNonce} onToken={setCaptchaToken} />
              <p className="hint">Pass the captcha before you send the report.</p>
            </div>
          ) : null}
          <div className="btn-row">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={
                busy || !needsCaptcha || title.trim().length < 3 || captchaToken.length === 0
              }
              onClick={() => void submit()}
            >
              <Icon name="send" size={12} />
              {busy ? "Sending…" : "Send the bug report"}
            </button>
          </div>
        </section>

        {rows.length === 0 && mode !== "loading" ? (
          <p className="settings-empty">No bug report yet. The first one is yours.</p>
        ) : (
          <ul className="request-list">
            {rows.map((row) => (
              <li key={row.id} className="request-card">
                <div className="request-main">
                  <div className="request-head">
                    <strong>{row.title}</strong>
                    <span className={`chip ${row.tag === "open" ? "chip--plain" : "chip--cyan"}`}>
                      {row.tag}
                    </span>
                  </div>
                  {row.detail.length > 0 ? <p>{row.detail}</p> : null}
                  <span className="hint mono">
                    {row.username} · {new Date(row.createdAt).toLocaleDateString()}
                    {row.tagReason.length > 0 ? ` · ${row.tagReason}` : ""}
                  </span>

                  {canModerate ? (
                    <div className="request-moderate">
                      <select
                        className="select"
                        aria-label={`Tag of ${row.title}`}
                        value={row.tag}
                        onChange={(event) => void changeTag(row.id, event.target.value as BugReportTag)}
                      >
                        {BUG_REPORT_TAGS.map((tag) => (
                          <option key={tag} value={tag}>
                            {tag}
                          </option>
                        ))}
                      </select>
                      <input
                        className="input"
                        aria-label={`Reason for ${row.title}`}
                        placeholder="Reason (optional)"
                        maxLength={400}
                        value={reasons[row.id] ?? ""}
                        onChange={(event) =>
                          setReasons((current) => ({ ...current, [row.id]: event.target.value }))
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
