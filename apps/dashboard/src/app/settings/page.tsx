"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  createKey,
  createProject,
  listKeys,
  listProjects,
  rememberProjectId,
  readRememberedProjectId,
  revokeKey,
  type ApiKeyPublic,
  type CreatedApiKey,
  type Project,
} from "@/lib/api";

export default function SettingsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>("");
  const [keys, setKeys] = useState<ApiKeyPublic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [freshSecret, setFreshSecret] = useState<CreatedApiKey | null>(null);

  const [newProjectName, setNewProjectName] = useState("");
  const [keyName, setKeyName] = useState("App key");
  const [scopes, setScopes] = useState({
    ingest: true,
    query: false,
    verify: false,
  });

  const refresh = useCallback(async (selected?: string) => {
    setError(null);
    try {
      const { items } = await listProjects();
      setProjects(items);
      const remembered = selected || readRememberedProjectId() || items[0]?.id || "";
      setProjectId(remembered);
      if (remembered) {
        rememberProjectId(remembered);
        const keyList = await listKeys(remembered);
        setKeys(keyList.items);
      } else {
        setKeys([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onSelectProject(id: string) {
    setProjectId(id);
    rememberProjectId(id);
    setFreshSecret(null);
    try {
      const keyList = await listKeys(id);
      setKeys(keyList.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load keys");
    }
  }

  async function onCreateProject(e: FormEvent) {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const project = await createProject({ name: newProjectName.trim() });
      setNewProjectName("");
      await refresh(project.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setBusy(false);
    }
  }

  async function onCreateKey(e: FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    const selectedScopes = (
      Object.entries(scopes) as Array<[keyof typeof scopes, boolean]>
    )
      .filter(([, on]) => on)
      .map(([name]) => name);
    if (selectedScopes.length === 0) {
      setError("Select at least one scope");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createKey(projectId, {
        name: keyName.trim() || "API key",
        scopes: selectedScopes,
      });
      setFreshSecret(created);
      const keyList = await listKeys(projectId);
      setKeys(keyList.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create key");
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(keyId: string) {
    if (!projectId) return;
    if (!window.confirm("Revoke this API key? Apps using it will fail auth.")) {
      return;
    }
    setBusy(true);
    try {
      await revokeKey(projectId, keyId);
      const keyList = await listKeys(projectId);
      setKeys(keyList.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke key");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="settings">
      <div className="page-head">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1>Settings</h1>
          <p className="muted">
            Manage projects and API keys used by the SDK. Full secrets are shown
            only when a key is created.
          </p>
        </div>
      </div>

      {error ? <div className="banner error">{error}</div> : null}

      <section className="panel stack">
        <h2>Projects</h2>
        <label className="field">
          <span>Active project</span>
          <select
            value={projectId}
            onChange={(e) => void onSelectProject(e.target.value)}
          >
            {projects.length === 0 ? (
              <option value="">No projects</option>
            ) : null}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.slug})
              </option>
            ))}
          </select>
        </label>
        <form className="inline-form" onSubmit={onCreateProject}>
          <input
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="New project name"
          />
          <button type="submit" className="btn ghost" disabled={busy}>
            Create project
          </button>
        </form>
      </section>

      <section className="panel stack">
        <h2>API keys</h2>
        {freshSecret ? (
          <div className="secret-card">
            <div className="banner ok">
              Copy this secret now — it will not be shown again.
            </div>
            <div className="secret-meta">
              <strong>{freshSecret.name}</strong>
              <span className="muted">{freshSecret.scopes.join(" · ")}</span>
            </div>
            <code className="secret-value">{freshSecret.secret}</code>
            <button
              type="button"
              className="btn ghost"
              onClick={() =>
                void navigator.clipboard.writeText(freshSecret.secret)
              }
            >
              Copy
            </button>
          </div>
        ) : null}

        <form className="stack" onSubmit={onCreateKey}>
          <label className="field">
            <span>Key name</span>
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Orders service"
            />
          </label>
          <div className="scope-row">
            {(["ingest", "query", "verify"] as const).map((scope) => (
              <label key={scope} className="check">
                <input
                  type="checkbox"
                  checked={scopes[scope]}
                  onChange={(e) =>
                    setScopes((prev) => ({ ...prev, [scope]: e.target.checked }))
                  }
                />
                {scope}
              </label>
            ))}
          </div>
          <button
            type="submit"
            className="btn primary"
            disabled={busy || !projectId}
          >
            Create API key
          </button>
        </form>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Prefix</th>
                <th>Scopes</th>
                <th>Created</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {keys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No API keys yet.
                  </td>
                </tr>
              ) : (
                keys.map((key) => (
                  <tr key={key.id}>
                    <td>{key.name}</td>
                    <td>
                      <code>{key.keyPrefix}…</code>
                    </td>
                    <td>{key.scopes.join(", ")}</td>
                    <td>{new Date(key.createdAt).toLocaleString()}</td>
                    <td>{key.revokedAt ? "Revoked" : "Active"}</td>
                    <td>
                      {!key.revokedAt ? (
                        <button
                          type="button"
                          className="btn danger"
                          disabled={busy}
                          onClick={() => void onRevoke(key.id)}
                        >
                          Revoke
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
