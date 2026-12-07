# Publishing `@auditlog/schema` and `@auditlog/sdk`

This document explains **where** to publish the packages and **how** to release them so other projects can `npm install` them.

## Recommended distribution model

| Artifact | Where to publish | Consumers |
|---|---|---|
| `@auditlog/schema` | npm public registry | Any language tooling that imports types/JSON Schema; required by SDK |
| `@auditlog/sdk` | npm public registry | Node/TypeScript applications |
| Platform (api/worker/dashboard) | GitHub + Docker images (GHCR) | Operators self-hosting AuditLog |
| Future managed cloud | Your SaaS | Teams that do not want to self-host |

**Start with npm + GitHub.** Docker images for the platform can follow once the API/worker Dockerfiles are production-hardened.

---

## Prerequisites

1. A GitHub (or GitLab) repository for this monorepo
2. An [npmjs.com](https://www.npmjs.com) account (or org)
3. Decide the npm scope: `@auditlog` (create the org on npm) **or** rename packages to your org, e.g. `@acme/audit-sdk`
4. Node 18+, pnpm 9+

GitHub organization: [AuditSDK](https://github.com/AuditSDK).

---

## 1. Prepare the packages

Publishable packages live in:

- `packages/schema` → `@auditlog/schema`
- `packages/sdk` → `@auditlog/sdk` (depends on schema)

They already include:

- `files` whitelist (`dist`, schema JSON, README)
- `publishConfig.access: public`
- `prepublishOnly` build + test
- `engines.node: >=18`

Update before release:

```json
"repository": {
  "type": "git",
  "url": "git+https://github.com/AuditSDK/AuditLogSDK.git",
  "directory": "packages/sdk"
}
```

Version both packages together for the MVP (`0.1.0`, `0.1.1`, …). After they stabilize you can independent-version with changesets.

---

## 2. Authenticate to npm

```bash
npm login
# or for CI:
# npm config set //registry.npmjs.org/:_authToken=$NPM_TOKEN
```

Create an org on npm named `auditlog` (or change package names to your existing scope).

Verify:

```bash
npm whoami
```

---

## 3. Build and test locally

```bash
pnpm install
pnpm --filter @auditlog/schema test
pnpm --filter @auditlog/sdk test
pnpm --filter @auditlog/schema build
pnpm --filter @auditlog/sdk build
```

Dry-run pack:

```bash
pnpm --filter @auditlog/schema exec npm pack --dry-run
pnpm --filter @auditlog/sdk exec npm pack --dry-run
```

Confirm `dist/**` and `json-schema/**` are included; `src/` and tests are not.

---

## 4. Resolve the workspace dependency for publish

In the monorepo, SDK depends on:

```json
"@auditlog/schema": "workspace:*"
```

npm cannot publish `workspace:*`. Before publishing the SDK, point it at the published version:

**Option A — publish schema first, then bump SDK dependency**

```bash
# 1) publish schema
pnpm --filter @auditlog/schema publish --access public

# 2) in packages/sdk/package.json set:
#    "@auditlog/schema": "^0.1.0"
# 3) pnpm install
# 4) publish sdk
pnpm --filter @auditlog/sdk publish --access public
```

**Option B — use changesets / pnpm publish -r**

```bash
# after configuring .npmrc and replacing workspace protocol on publish
pnpm -r publish --access public --filter @auditlog/schema --filter @auditlog/sdk
```

pnpm can rewrite `workspace:*` to the real version during `pnpm publish` when both packages are released from the same workspace. Prefer:

```bash
pnpm publish -r --filter @auditlog/schema --filter @auditlog/sdk --access public
```

(Order: schema must be on the registry before SDK consumers install; releasing both in one `pnpm -r publish` is fine if schema is published first in the recursive order.)

---

## 5. First release commands (manual)

```bash
git checkout main
git pull

# bump version in packages/schema/package.json and packages/sdk/package.json
# e.g. 0.1.0 → 0.1.1

pnpm install
pnpm --filter @auditlog/schema test
pnpm --filter @auditlog/sdk test

pnpm --filter @auditlog/schema publish --access public
pnpm --filter @auditlog/sdk publish --access public

git add packages/*/package.json pnpm-lock.yaml
git commit -m "chore: release @auditlog/schema and @auditlog/sdk v0.1.0"
git tag v0.1.0
git push && git push --tags
```

---

## 6. GitHub Actions (recommended)

Create `.github/workflows/publish.yml`:

```yaml
name: Publish npm packages
on:
  release:
    types: [published]

jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write   # for npm provenance (optional but recommended)
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          registry-url: https://registry.npmjs.org
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @auditlog/schema test
      - run: pnpm --filter @auditlog/sdk test
      - run: pnpm --filter @auditlog/schema build
      - run: pnpm --filter @auditlog/sdk build
      - run: pnpm --filter @auditlog/schema publish --access public --no-git-checks
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
      - run: pnpm --filter @auditlog/sdk publish --access public --no-git-checks
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

Add repository secret `NPM_TOKEN` (Automation token from npm).

Release flow: bump versions → merge → GitHub Release `v0.1.0` → workflow publishes.

---

## 7. Alternative registries

| Target | When to use | Notes |
|---|---|---|
| **npmjs.com** | Open-source / public SDK | Default recommendation |
| **GitHub Packages** | Private org packages | Set `publishConfig.registry` to `https://npm.pkg.github.com` and scope to `@auditsdk` |
| **Verdaccio / self-hosted** | Air-gapped enterprises | Point `.npmrc` registry at your host |
| **Git dependency** | Pre-npm dogfooding | `npm i github:AuditSDK/AuditLogSDK#v0.1.0` (awkward for monorepo subpaths; prefer npm) |

For GitHub Packages, package names should match the GitHub owner scope, e.g. `@auditsdk/audit-sdk`.

---

## 8. Platform images (optional next step)

After the SDK is on npm, publish runnable images:

```bash
docker build --target api -t ghcr.io/AuditSDK/auditlog-api:0.1.0 .
docker build --target worker -t ghcr.io/AuditSDK/auditlog-worker:0.1.0 .
docker build --target dashboard -t ghcr.io/AuditSDK/auditlog-dashboard:0.1.0 .
docker push ghcr.io/AuditSDK/auditlog-api:0.1.0
# ...
```

Document image tags next to each GitHub Release.

---

## 9. Post-publish verification

```bash
mkdir /tmp/auditlog-smoke && cd /tmp/auditlog-smoke
npm init -y
npm install @auditlog/sdk @auditlog/schema
node -e "const { AuditClient } = require('@auditlog/sdk'); console.log(typeof AuditClient)"
```

Update your app docs / README install snippet from workspace paths to:

```bash
npm install @auditlog/sdk @auditlog/schema
```

---

## 10. Versioning policy (suggested)

- **0.x** — MVP; breaking changes allowed with changelog notes
- **1.0.0** — stable event schema + SDK API; follow semver strictly
- Schema breaks (removing fields, changing hash canonicalization) require a **major** bump and a migration note — hash-chain verification depends on stable canonicalization

---

## 11. Checklist

- [ ] Confirm GitHub org `AuditSDK` links in package.json / docs
- [ ] npm org/scope created
- [ ] `NPM_TOKEN` in CI (or local `npm login`)
- [ ] Tests green
- [ ] Schema published before / with SDK
- [ ] Git tag + GitHub Release
- [ ] Smoke-install from the registry
- [ ] Integration guide points at the published package names

Consumers should then follow [INTEGRATION.md](./INTEGRATION.md).
