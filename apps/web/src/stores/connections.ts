import { normalizeRecoveryEmail, parseRepo } from "@keyrig/core";
import { readStoredDocument, writeStoredDocument, type StorageLike } from "@keyrig/shared";

/**
 * The profile of one account on this device.
 *
 * The recovery email and the GitHub login are links, not sign-in factors. The
 * GitHub token is not here: it lives in the encrypted vault. This record holds
 * only labels and the switch that allows the AI to commit.
 */

const CONNECTIONS_STORAGE_KEY = "keyrig.connections.v1";
const CONNECTIONS_SCHEMA_VERSION = 1;

export interface AccountConnections {
  recoveryEmail: string | null;
  githubLogin: string | null;
  /** "owner/repo". An empty string means no repository. */
  githubRepo: string;
  githubBranch: string;
  /** The profile switch that allows the AI to commit. */
  commitPermit: boolean;
}

const DEFAULT_CONNECTIONS: AccountConnections = {
  recoveryEmail: null,
  githubLogin: null,
  githubRepo: "",
  githubBranch: "main",
  commitPermit: false,
};

function gmailOrNull(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  try {
    return normalizeRecoveryEmail(value);
  } catch {
    return null;
  }
}

/** N-06: the reason the commit switch cannot turn on, or null when it can. */
export function commitPermitProblem(repo: string): string | null {
  const text = repo.trim();
  if (text.length === 0) {
    return "Add a repository as owner/repo, then turn the switch on.";
  }
  try {
    parseRepo(text);
  } catch {
    return "Use owner/repo for the repository, then turn the switch on.";
  }
  return null;
}

export function normalizeConnections(input: unknown): AccountConnections {
  const source = input !== null && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const login =
    typeof source.githubLogin === "string" && source.githubLogin.trim().length > 0
      ? source.githubLogin.trim().slice(0, 80)
      : null;
  const repo = typeof source.githubRepo === "string" ? source.githubRepo.trim().slice(0, 140) : "";
  const branch =
    typeof source.githubBranch === "string" && source.githubBranch.trim().length > 0
      ? source.githubBranch.trim().slice(0, 200)
      : DEFAULT_CONNECTIONS.githubBranch;
  return {
    recoveryEmail: gmailOrNull(source.recoveryEmail),
    githubLogin: login,
    githubRepo: repo,
    githubBranch: branch,
    // A commit needs an account and a valid owner/repo repository.
    commitPermit:
      source.commitPermit === true && login !== null && commitPermitProblem(repo) === null,
  };
}

export function readConnections(storage: StorageLike): AccountConnections {
  return (
    readStoredDocument(storage, CONNECTIONS_STORAGE_KEY, CONNECTIONS_SCHEMA_VERSION, normalizeConnections) ?? {
      ...DEFAULT_CONNECTIONS,
    }
  );
}

export function writeConnections(storage: StorageLike, patch: Partial<AccountConnections>): AccountConnections {
  const next = normalizeConnections({ ...readConnections(storage), ...patch });
  try {
    writeStoredDocument(storage, CONNECTIONS_STORAGE_KEY, CONNECTIONS_SCHEMA_VERSION, next);
  } catch {
    // A full storage must not stop the profile form.
  }
  return next;
}
