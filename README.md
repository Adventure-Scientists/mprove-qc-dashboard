# M-PROVE data quality dashboard

A static web app for reviewing and correcting M-PROVE Survey123 submissions.
People sign in with their Adventure Scientists ArcGIS account. Every read and edit
runs as that person, so ArcGIS Online sharing decides who sees and edits what.

What it does:

- Map and sortable table of every survey, colored by status (orange = errors,
  amber = warnings, aqua = approved).
- Filters by site, date range, issue status, review status and free text.
- Automatic checks on each survey: missing or impossible dates, plot that
  doesn't match the site, location far from the site's other surveys, duplicate
  plot and day, PMU answers that don't add up (skipped with items recorded,
  coverage % with no items), missing PMU photos, item counts that are missing,
  zero or unusually high, "other" with no description, and full series marked
  with skipped PMUs. Thresholds are set in `config.js`.
- A detail panel for editing survey fields, PMU answers and every plastic item
  record (including the multi-select size and "how found" questions), with all
  photos grouped by PMU.
- Review buttons (Approve / Needs fix) once the review fields exist (step 3).
- Download the list of issues as CSV.
- English / Bahasa Indonesia switch in the top bar. The choice is remembered in
  that browser. Questions and answer choices use the survey's own wording in each
  language (from `form-labels.js`); everything else is in `i18n.js`.
- An **editing switch** in the top bar. Everyone sees whether editing is on or off;
  only usernames in `editAdmins` (config.js) see the button. It sets the QC view's
  capabilities to `Query,Update,Editing` (on) or `Query` (off) through the admin
  `updateDefinition` endpoint, so ArcGIS itself refuses edits when it's off; the page
  also turns read-only. Owners and org admins can still edit through ArcGIS when it's
  off. Survey123 submissions go to the source service and aren't affected.
- A **Charts** tab (`charts.js`, link straight to it with `#charts`), drawn from the
  same filtered surveys: monitoring progress per plot and week (with overdue
  plots against the 2-week / monthly schedule), the pollution gradient by site and
  zone, plastic cover over time in the HyperClean plots, and plastic type, how items
  were found and item size. Each chart has a table view. Plot lists, HyperClean
  groups, the visit schedule and the PMU target come from the study design doc and
  live in `config.js`.
- A **Site Map** tab (link straight to it with `#map`): every point in the site
  coordinates spreadsheet (plots, lean plots, Kauffman subplots, zone entry points,
  eDNA points) on a satellite map. Hovering shows all of that point's spreadsheet
  columns plus its survey count; clicking shows photos from the latest survey at
  that plot and buttons that set the Site filter and open Review data or Charts.
  Points come from `site-points.js`; after the spreadsheet ("Excel_Coordinat_MPROVE.xlsx",
  Drive: Build / M-PROVE Partner Documents / Site Map) changes, download it as .xlsx and run
  `python3 tools/build_site_points.py path/to/Excel_Coordinat_MPROVE.xlsx`.
  Sheet plot codes are matched to survey plot IDs ignoring zero padding (P01 = P1);
  codes the surveys write differently go in `sitePlotAliases` in `config.js`.
  Points whose code isn't in the design, whose HyperClean role differs from the
  design, or whose Zone column disagrees with the code get a ⚠ note.

It never deletes records. Edits go through `applyEdits` as updates only.

Data source: the "M-PROVE  App" feature service (item `ed48099d35df405a95a2027b31384da8`,
owned by mapping_AdvSciAdmin). Layer 0 is the survey; tables 1–5 are the plastic
items for the reference, north, east, south and west PMUs.

## Setup

### 1. Register the app for ArcGIS sign-in

In ArcGIS Online: **Content → New item → Developer credentials → OAuth 2.0 credentials**.

- Redirect URLs: add every address the app is served from, for example
  `http://localhost:8765` for local testing and the final hosted address
  (`https://adventure-scientists.github.io/mprove-qc-dashboard/`).
- No privileges or secrets are needed: the app uses the signed-in user's own rights.

Copy the **Client ID** into `appId` in `config.js`. The client ID is public;
it's safe to commit.

### Current setup (2026-12-14)

- OAuth credentials item: "M-PROVE QC Dashboard sign-in" (client ID in `config.js`),
  redirect URLs `http://localhost:8765` and the GitHub Pages address below.
- View: "M-PROVE QC view" (item `38bcf6acd09849a9b093f3179bacced5`, owned by
  mapping_AdvSciAdmin): Query + attribute-only Update, no add or delete.
- Group: "M-PROVE QC Reviewers" (`d68814ad85cd476d8cd2d666ec8b9c51`), invitation only,
  visible to members only, open to accounts from any ArcGIS organization (outside
  accounts must accept the invitation). Only owner and managers can add content.
  Partner instructions (Bahasa Indonesia + English) are on the Notion page
  "M-PROVE Data Dashboard" under Projects / 2026-2028 M-PROVE (Mangroves).
  Members so far: rjones_advsci (owner), mapping_AdvSciAdmin (manager).
- The view is shared with the group. Only an item's owner can share it to a group,
  so mapping_AdvSciAdmin (the view's owner) had to be a group manager to add it.
- Not yet done: add the reviewers.

### 2. Give the team access through a QC view (recommended)

Right now the source service is private, isn't shared with any group, and its
public capabilities are only `Create, Editing`, which is right for the Survey123 form.
Only admins and the owner can read it. Rather than opening up the source:

1. On the source feature layer item, **Create View Layer**. Name it e.g.
   "M-PROVE QC view".
2. In the view's settings, enable editing with **Update only** (no add, no delete),
   and turn on querying.
3. Optional: hide fields reviewers shouldn't see in the view's field definitions.
4. Create a group (e.g. "M-PROVE QC") with the reviewers, and share only the
   view with it.
5. Set `serviceUrl` in `config.js` to the view's FeatureServer URL.

Edits made through the view write to the same data the Survey123 form writes to.

### 3. Add review fields (to store approve / needs-fix)

Add four hidden questions to the M-PROVE XLSForm in Survey123 Connect and
republish, so the fields survive future republishing:

| type | name | bind::esri:fieldType |
|---|---|---|
| hidden | qc_status | (default text) |
| hidden | qc_notes | (default text, set `bind::esri:fieldLength` 1000) |
| hidden | qc_reviewer | (default text) |
| hidden | qc_date | esriFieldTypeDate |

The app detects these fields and switches on the review panel. Field names can
be changed in `config.qcFields`.

### 4. Host it

Hosted on GitHub Pages: **https://adventure-scientists.github.io/mprove-qc-dashboard/**

The source lives in this folder of the `mangroves` project. The public repo
[Adventure-Scientists/mprove-qc-dashboard](https://github.com/Adventure-Scientists/mprove-qc-dashboard)
holds only this folder's files, and Pages serves its `main` branch. To publish
changes, commit them here, then from the `mangroves` folder run:

```bash
git subtree push --prefix qc-dashboard https://github.com/Adventure-Scientists/mprove-qc-dashboard.git main
```

The repo is public because the org is on GitHub's free plan, which only serves
Pages from public repos. Nothing in these files is secret: the data still requires
signing in with an account in the M-PROVE QC Reviewers group.

## Run locally

```bash
cd qc-dashboard && python3 -m http.server 8765 --bind 127.0.0.1
```

Then open http://localhost:8765 (it must be a registered redirect URL).

## Things to know

- Times are shown and edited in `Asia/Makassar` (WITA). The service stores UTC.
- Survey123 calculations don't re-run when records are edited here. If the form
  calculates a field from others, update both.
- If the survey is republished with renamed questions, the edit form follows the
  new fields automatically, but the checks in `app.js` (`issuesFor`) refer to
  field names like `<pmu>_pmu_monitored` and may need updating.
- After changing question wording in Survey123 Connect and republishing,
  regenerate the labels so the dashboard matches the form, then commit and publish:
  `python3 tools/build_form_labels.py "$HOME/ArcGIS/My Survey Designs/f6fb64e75c4d44f2ba539bc19c940044/M-PROVE  App.xml"`.
  New dashboard text goes in both languages in `i18n.js`.
- Photos load at full size. Fine for a few dozen surveys at a time. For hundreds,
  filter first.
