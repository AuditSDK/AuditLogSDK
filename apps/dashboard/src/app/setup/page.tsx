"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  completeSetup,
  rememberProjectId,
  type CreatedApiKey,
} from "@/lib/api";

type Step = 1 | 2 | 3;

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [createdKeys, setCreatedKeys] = useState<CreatedApiKey[] | null>(null);

  const [projectName, setProjectName] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");

  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const derivedSlug = useMemo(
    () => (slugTouched ? projectSlug : slugify(projectName)),
    [projectName, projectSlug, slugTouched],
  );

  async function onFinish(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setBusy(true);
    try {
      const result = await completeSetup({
        project: {
          name: projectName.trim(),
          slug: derivedSlug || undefined,
          description: description.trim() || undefined,
          industry: industry.trim() || undefined,
          website: website.trim() || undefined,
        },
        admin: {
          name: adminName.trim(),
          email: email.trim(),
          password,
        },
      });
      rememberProjectId(result.project.id);
      setCreatedKeys(result.keys);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card panel">
        <p className="eyebrow">First-run setup</p>
        <h1>Welcome to AuditLog</h1>
        <p className="muted">
          Create your first project workspace and admin account. Starter API
          keys are minted at the end — copy them once.
        </p>

        <ol className="steps">
          <li className={step === 1 ? "active" : step > 1 ? "done" : ""}>
            Project
          </li>
          <li className={step === 2 ? "active" : step > 2 ? "done" : ""}>
            Admin
          </li>
          <li className={step === 3 ? "active" : ""}>Keys</li>
        </ol>

        {error ? <div className="banner error">{error}</div> : null}

        {step === 1 ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!projectName.trim()) {
                setError("Project name is required");
                return;
              }
              setError(null);
              setStep(2);
            }}
          >
            <label className="field">
              <span>Project name</span>
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Acme Payments"
                required
                autoFocus
              />
            </label>
            <label className="field">
              <span>Slug</span>
              <input
                value={derivedSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setProjectSlug(e.target.value);
                }}
                placeholder="acme-payments"
              />
            </label>
            <label className="field">
              <span>Description</span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description (optional)"
              />
            </label>
            <div className="row-2">
              <label className="field">
                <span>Industry</span>
                <input
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              <label className="field">
                <span>Website</span>
                <input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://"
                />
              </label>
            </div>
            <button type="submit" className="btn primary">
              Continue
            </button>
          </form>
        ) : null}

        {step === 2 ? (
          <form className="stack" onSubmit={onFinish}>
            <label className="field">
              <span>Your name</span>
              <input
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                required
                autoFocus
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <label className="field">
              <span>Confirm password</span>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <div className="actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => setStep(1)}
                disabled={busy}
              >
                Back
              </button>
              <button type="submit" className="btn primary" disabled={busy}>
                {busy ? "Creating…" : "Create workspace"}
              </button>
            </div>
          </form>
        ) : null}

        {step === 3 && createdKeys ? (
          <div className="stack">
            <div className="banner ok">
              Workspace ready. Copy these keys now — the full secret is shown
              only once.
            </div>
            {createdKeys.map((key) => (
              <SecretCard key={key.id} apiKey={key} />
            ))}
            <button
              type="button"
              className="btn primary"
              onClick={() => router.push("/")}
            >
              Open console
            </button>
          </div>
        ) : null}
      </div>
    </main>
  );
}

function SecretCard({ apiKey }: { apiKey: CreatedApiKey }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="secret-card">
      <div className="secret-meta">
        <strong>{apiKey.name}</strong>
        <span className="muted">{apiKey.scopes.join(" · ")}</span>
      </div>
      <code className="secret-value">{apiKey.secret}</code>
      <button
        type="button"
        className="btn ghost"
        onClick={async () => {
          await navigator.clipboard.writeText(apiKey.secret);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
