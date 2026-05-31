---
name: Cross-org team scoping
description: How to scope team lists to an entity's org (not the user's active org) for cross-org create/detail flows
---

# Cross-org team scoping

When a user belongs to multiple orgs, a detail page (or the header "+" create
dialog) may show an entity that lives in an org *other* than the user's active
one. Team lists must be scoped to the **entity's** org, not `req.user.companyId`.

**Why:** The `/api/teams`, `/api/teams/all`, and `/api/teams/company-teams`
endpoints default to the caller's active company. Without an override, a
cross-org issue's Team dropdown showed the wrong org's teams, and create-from-
header landed items with an empty/stale teamId.

**How to apply:**
- These three team endpoints accept an optional `?companyId=` query param,
  validated via `storage.isUserInCompany(userId, companyId)` (403 otherwise).
  Pass it from the client and include companyId in the react-query key.
- The `issues` table has **no** companyId column — it is derived from the
  team's company. `/api/issues/:id` attaches `companyId` from the team so the
  client can scope its team queries.
- In the create dialog, always re-validate the form's teamId against the loaded
  (org-scoped) teams even when the form is dirty, and disable submit until a
  valid team is chosen — otherwise typing a title first leaves teamId empty.
- Other detail pages (todo/goal/headline) have the same latent cross-org
  dropdown issue and would need the same treatment.
