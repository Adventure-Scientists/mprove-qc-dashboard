/* M-PROVE data quality dashboard.
 * Sign-in: ArcGIS OAuth 2.0 (authorization code + PKCE). Every read and edit runs
 * as the signed-in person, so the feature service's sharing and editing settings
 * decide what they can see and change. Nothing here can delete records.
 */
require([
  "esri/config",
  "esri/identity/OAuthInfo",
  "esri/identity/IdentityManager",
  "esri/portal/Portal",
  "esri/request",
  "esri/Map",
  "esri/views/MapView",
  "esri/layers/GraphicsLayer",
  "esri/Graphic",
  "esri/intl",
], (esriConfig, OAuthInfo, esriId, Portal, esriRequest, EsriMap, MapView, GraphicsLayer, Graphic, intl) => {
  const C = window.QC_CONFIG;
  const I = window.QC_I18N, t = I.t;
  const FL = window.QC_FORM_LABELS || { fields: {}, choices: {} };
  const SHARING = C.portalUrl + "/sharing";
  const SYSTEM = new Set(["CreationDate", "Creator", "EditDate", "Editor", "parentglobalid"]);
  const QCF = Object.values(C.qcFields);

  const S = {
    user: null,
    svc: null,
    layers: {}, // layerId -> metadata
    tables: {}, // pmu -> layerId
    surveys: [],
    byOid: new Map(),
    edits: {}, // "layerId:oid" -> {field: value}
    selected: null,
    sort: { key: "date", desc: true },
    qcOn: false,
    view: null,
    gfx: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const normGid = (g) => String(g || "").replace(/[{}]/g, "").toLowerCase();
  const pretty = (code) =>
    String(code ?? "")
      .replace(/^under_/, "under ")
      .replace(/(\d)_(\d)/g, "$1–$2")
      .replace(/_/g, " ");

  // ---------- wording in the chosen language ----------
  const PMU_SUFFIX = new RegExp(`_(${C.pmus.join("|")})$`);
  const pmuName = (p) => t("pmu_" + p);
  const statusName = (q) => (I.has("status_" + q) ? t("status_" + q) : pretty(q));
  const photoName = (k) => (I.has("photo_" + k) ? t("photo_" + k) : pretty(k));
  const fromForm = (entry) => entry && (entry[I.lang] || entry.en);
  const choiceName = (field, code, fallback) => fromForm((FL.choices[field] || {})[code]) || fallback;

  // ---------- time zone helpers ----------
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone: C.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  function parts(ms) {
    const o = {};
    for (const p of dtf.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = Number(p.value);
    return o;
  }
  function tzOffset(ms) {
    const p = parts(ms);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  }
  const pad = (n) => String(n).padStart(2, "0");
  function localDate(ms) {
    if (ms == null) return "";
    const p = parts(ms);
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  }
  function localDateTime(ms) {
    if (ms == null) return "";
    const p = parts(ms);
    return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
  }
  function localToUtc(str) {
    if (!str) return null;
    const [d, t = "00:00"] = str.split("T");
    const [y, m, da] = d.split("-").map(Number);
    const [h, mi] = t.split(":").map(Number);
    const guess = Date.UTC(y, m - 1, da, h, mi);
    return guess - tzOffset(guess - tzOffset(guess));
  }
  const isDateTimeField = (f) => /time/i.test(f.name);

  // ---------- requests ----------
  async function rest(url, query = {}, method = "auto") {
    const r = await esriRequest(url, { query: { f: "json", ...query }, method, responseType: "json" });
    if (r.data && r.data.error) throw new Error(r.data.error.message || "Request failed");
    return r.data;
  }
  async function queryAll(layerId, geometry) {
    const meta = S.layers[layerId];
    const out = [];
    let offset = 0;
    for (;;) {
      const d = await rest(`${C.serviceUrl}/${layerId}/query`, {
        where: "1=1", outFields: "*", returnGeometry: !!geometry, outSR: 4326,
        orderByFields: meta.objectIdField, resultOffset: offset, resultRecordCount: 1000,
      });
      out.push(...d.features);
      if (!d.exceededTransferLimit || !d.features.length) break;
      offset += d.features.length;
    }
    return out;
  }
  async function attachmentsFor(layerId) {
    if (!S.layers[layerId].hasAttachments) return new Map();
    const d = await rest(`${C.serviceUrl}/${layerId}/queryAttachments`, { definitionExpression: "1=1" });
    const m = new Map();
    for (const g of d.attachmentGroups || []) m.set(g.parentObjectId, g.attachmentInfos);
    return m;
  }
  function token() {
    const c = esriId.findCredential(C.serviceUrl) || esriId.findCredential(SHARING);
    return c ? c.token : "";
  }
  const attUrl = (layerId, oid, attId) =>
    `${C.serviceUrl}/${layerId}/${oid}/attachments/${attId}?token=${encodeURIComponent(token())}`;

  // ---------- sign-in ----------
  esriConfig.portalUrl = C.portalUrl;
  if (C.appId) {
    esriId.registerOAuthInfos([
      new OAuthInfo({ appId: C.appId, portalUrl: C.portalUrl, popup: false, flowType: "authorization-code" }),
    ]);
  }

  async function init() {
    try {
      await esriId.checkSignInStatus(SHARING);
      await start();
    } catch (e) {
      showSignin(C.appId ? null : () => t("signin_no_app"));
    }
  }
  // msg is a function so the message can be redrawn in another language.
  function showSignin(msg) {
    S.signinMsg = msg;
    $("#signin").hidden = false;
    $("#app").hidden = true;
    $("#signin-msg").textContent = msg ? msg() : "";
    $("#signin-btn").disabled = !C.appId;
  }
  $("#signin-btn").addEventListener("click", () => {
    esriId.getCredential(SHARING).then(start).catch((e) => showSignin(() => e.message));
  });

  async function start() {
    const portal = new Portal({ url: C.portalUrl, authMode: "immediate" });
    await portal.load();
    S.user = portal.user;
    renderUser();
    $("#user").addEventListener("click", (e) => {
      if (e.target.id !== "signout") return;
      if (dirtyCount() && !confirm(t("confirm_signout"))) return;
      esriId.destroyCredentials();
      location.reload();
    });
    $("#signin").hidden = true;
    try {
      await loadData();
    } catch (e) {
      showSignin(() => t("signin_no_data", { user: S.user.username, error: e.message }));
      $("#signin-btn").disabled = true;
      return;
    }
    $("#filters").hidden = false;
    $("#tabs").hidden = false;
    showTab(S.tab);
  }

  // ---------- tabs: review data / charts / site map ----------
  const TAB_HASH = { charts: "#charts", map: "#map" };
  S.tab = Object.keys(TAB_HASH).find((k) => TAB_HASH[k] === location.hash) || "review";
  function showTab(tab) {
    S.tab = tab;
    $("#app").hidden = tab !== "review";
    $("#charts").hidden = tab !== "charts";
    $("#sitemap").hidden = tab !== "map";
    $("#tip").hidden = true;
    document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    history.replaceState(null, "", TAB_HASH[tab] || location.pathname + location.search);
    if (tab === "review") initMap();
    if (tab === "map") initSiteMap();
    render();
  }
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b && b.dataset.tab !== S.tab) showTab(b.dataset.tab);
  });
  function renderCharts(list) {
    if (S.tab !== "charts" || !window.QC_CHARTS) return;
    window.QC_CHARTS.render(list, {
      C, t, esc, localDate, choiceName, FL, lang: I.lang,
      filters: { site: $("#f-site").value, from: $("#f-from").value, to: $("#f-to").value },
    });
  }

  // ---------- data ----------
  async function loadData() {
    await readEditState();
    const all = [...(S.svc.layers || []), ...(S.svc.tables || [])];
    await Promise.all(all.map(async (l) => (S.layers[l.id] = await rest(`${C.serviceUrl}/${l.id}`))));
    for (const l of S.svc.tables || []) {
      const m = /plastic_observation_(\w+)$/.exec(l.name);
      if (m && C.pmus.includes(m[1])) S.tables[m[1]] = l.id;
    }
    const L = C.surveyLayerId;
    const fieldNames = new Set(S.layers[L].fields.map((f) => f.name));
    S.qcOn = [C.qcFields.status, C.qcFields.notes].every((f) => fieldNames.has(f));

    const tableIds = Object.values(S.tables);
    const [feats, att, ...rest2] = await Promise.all([
      queryAll(L, true),
      attachmentsFor(L),
      ...tableIds.map((id) => queryAll(id, false)),
      ...tableIds.map((id) => attachmentsFor(id)),
    ]);
    const tableRows = rest2.slice(0, tableIds.length);
    const tableAtt = rest2.slice(tableIds.length);
    const oidF = S.layers[L].objectIdField;

    S.surveys = feats.map((f) => ({
      oid: f.attributes[oidF],
      gid: normGid(f.attributes[S.layers[L].globalIdField || "globalid"]),
      attr: f.attributes,
      geom: f.geometry,
      photos: att.get(f.attributes[oidF]) || [],
      items: Object.fromEntries(C.pmus.map((p) => [p, []])),
      issues: [],
    }));
    S.byOid = new Map(S.surveys.map((s) => [s.oid, s]));
    const byGid = new Map(S.surveys.map((s) => [s.gid, s]));
    Object.entries(S.tables).forEach(([pmu, id], i) => {
      const toid = S.layers[id].objectIdField;
      for (const r of tableRows[i]) {
        const s = byGid.get(normGid(r.attributes.parentglobalid));
        if (s) s.items[pmu].push({ layerId: id, oid: r.attributes[toid], attr: r.attributes, photos: tableAtt[i].get(r.attributes[toid]) || [] });
      }
    });
    computeAllIssues();
    fillSiteFilter();
    renderEditState();
  }

  // ---------- editing switch ----------
  // Editing is on when the QC view allows updates. That's enforced by ArcGIS, so the
  // read-only page below is a courtesy: a stale page's saves would be refused anyway.
  const ADMIN_URL = C.serviceUrl.replace("/rest/services/", "/rest/admin/services/");
  const EDIT_CAPS = "Query,Update,Editing", READ_CAPS = "Query";
  async function readEditState() {
    S.svc = await rest(C.serviceUrl, { _: Date.now() });
    const lyr = await rest(`${C.serviceUrl}/${C.surveyLayerId}`, { _: Date.now() });
    S.canEdit = /Update/.test(S.svc.capabilities || "") && /Update/.test(lyr.capabilities || "");
  }
  const isEditAdmin = () => !!S.user && (C.editAdmins || []).includes(S.user.username);
  function renderEditState() {
    const el = $("#edit-state");
    if (!S.svc) { el.hidden = true; return; }
    el.hidden = false;
    el.className = "edit-state " + (S.canEdit ? "on" : "off");
    el.innerHTML = `<span>${esc(t(S.canEdit ? "edit_on" : "edit_off"))}</span>` +
      (isEditAdmin() ? `<button type="button" id="edit-switch">${esc(t(S.canEdit ? "edit_turn_off" : "edit_turn_on"))}</button>` : "");
  }
  $("#edit-state").addEventListener("click", async (e) => {
    if (e.target.id !== "edit-switch") return;
    const turnOn = !S.canEdit;
    if (!turnOn && dirtyCount() && !confirm(t("confirm_reload"))) return;
    if (!confirm(t(turnOn ? "edit_confirm_on" : "edit_confirm_off"))) return;
    e.target.disabled = true;
    try {
      const r = await esriRequest(`${ADMIN_URL}/updateDefinition`, {
        method: "post", responseType: "json",
        query: { f: "json", async: false, updateDefinition: JSON.stringify({ capabilities: turnOn ? EDIT_CAPS : READ_CAPS }) },
      });
      if (r.data && r.data.error) throw new Error(r.data.error.message || "Request failed");
      if (r.data && r.data.success === false) throw new Error("ArcGIS refused the change");
      if (!turnOn) S.edits = {};
      await readEditState();
      if (S.canEdit !== turnOn) throw new Error(t("edit_not_applied"));
      toast(t(turnOn ? "edit_now_on" : "edit_now_off"));
    } catch (err) {
      toast(t("edit_failed", { error: err.message }), true);
      try { await readEditState(); } catch (e2) { /* keep last known state */ }
    }
    renderEditState();
    render();
    renderDetail();
  });

  // ---------- automatic checks ----------
  function siteCenters() {
    const by = {};
    for (const s of S.surveys) {
      if (!s.geom || !s.attr.site) continue;
      (by[s.attr.site] ||= []).push(s.geom);
    }
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    const out = {};
    for (const [k, g] of Object.entries(by)) out[k] = { x: med(g.map((p) => p.x)), y: med(g.map((p) => p.y)) };
    return out;
  }
  function km(a, b) {
    const R = 6371, r = Math.PI / 180;
    const dLat = (b.y - a.y) * r, dLon = (b.x - a.x) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.y * r) * Math.cos(b.y * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function computeAllIssues() {
    const centers = siteCenters();
    const dupKey = (s) => `${s.attr.site}|${s.attr.plot_id}|${localDate(s.attr.date_time)}`;
    const dups = {};
    for (const s of S.surveys) (dups[dupKey(s)] ||= []).push(s.oid);
    for (const s of S.surveys) s.issues = issuesFor(s, centers, dups[dupKey(s)].filter((o) => o !== s.oid));
  }
  function issuesFor(s, centers, dupOids) {
    const a = s.attr, out = [];
    // text() builds the message in whichever language is chosen when it's shown.
    const add = (level, key, vars = {}, pmu) =>
      out.push({ level, pmu, text: () => t(key, typeof vars === "function" ? vars() : vars) });
    const now = Date.now();
    const earliest = localToUtc(C.checks.earliestDate + "T00:00");

    if (!a.site) add("error", "i_site_missing");
    if (!a.plot_id) add("error", "i_plot_missing");
    else if (a.site && !String(a.plot_id).startsWith(a.site + "_")) add("error", "i_plot_site", { plot: a.plot_id, site: a.site });
    if (a.date_time == null) add("error", "i_date_missing");
    else if (a.date_time > now + 864e5) add("error", "i_date_future");
    else if (a.date_time < earliest) add("warn", "i_date_early", { date: C.checks.earliestDate });
    if (a.date_plot_last_cleaned != null && a.date_time != null && a.date_plot_last_cleaned > a.date_time)
      add("error", "i_cleaned_after");
    if (!s.geom || (s.geom.x === 0 && s.geom.y === 0)) add("error", "i_no_location");
    else if (a.site && centers[a.site]) {
      const d = km(s.geom, centers[a.site]);
      if (d > C.checks.siteRadiusKm) add("warn", "i_far", { km: d.toFixed(1), site: a.site });
    }
    if (dupOids.length) add("warn", "i_dup", { list: "#" + dupOids.join(", #") });

    const kw = new Set(s.photos.map((p) => p.keywords));
    let skipped = 0;
    for (const pmu of C.pmus) {
      const mon = a[`${pmu}_pmu_monitored`];
      const cov = a[`plastic_coverage_percent_${pmu}`];
      const items = s.items[pmu];
      const P = () => ({ pmu: pmuName(pmu) });
      const PV = (extra) => () => ({ pmu: pmuName(pmu), ...extra });
      if (mon == null || mon === "") { add("error", "i_mon_missing", P, pmu); continue; }
      if (mon === "no") {
        skipped++;
        if (!a[`pmu_skip_reason_${pmu}`]) add("warn", "i_skip_reason", P, pmu);
        if (items.length) add("error", "i_skip_items", PV({ n: items.length }), pmu);
        continue;
      }
      if (cov == null) add("warn", "i_cov_missing", P, pmu);
      else if (cov < 0 || cov > 100) add("error", "i_cov_range", PV({ cov }), pmu);
      else if (cov > 0 && !items.length) add("warn", "i_cov_no_items", PV({ cov }), pmu);
      else if (cov === 0 && items.length) add("warn", "i_items_no_cov", PV({ n: items.length }), pmu);
      const expected = [...C.expectedPhotos.all.map((k) => k.replace("{pmu}", pmu)), ...(C.expectedPhotos[pmu] || [])];
      const missing = expected.filter((k) => !kw.has(k));
      if (missing.length)
        add("warn", "i_photos_missing", () => ({ pmu: pmuName(pmu), list: missing.map((k) => photoName(k.replace(PMU_SUFFIX, ""))).join(", ") }), pmu);
      items.forEach((it, i) => {
        const v = (base) => it.attr[`${base}_${pmu}`];
        const N = (extra) => () => ({ item: t("i_item", { pmu: pmuName(pmu), n: i + 1 }), ...extra });
        if (!v("waste_items")) add("error", "i_type_missing", N(), pmu);
        if (v("waste_items") === "other" && !v("notes_other_waste")) add("warn", "i_other_desc", N(), pmu);
        const c = v("number_item_in_pmu");
        if (c == null) add("error", "i_count_missing", N(), pmu);
        else if (c <= 0) add("error", "i_count_low", N({ c }), pmu);
        else if (c > C.checks.maxItemCount) add("warn", "i_count_high", N({ c }), pmu);
        if (!v("item_size")) add("warn", "i_size_missing", N(), pmu);
        if (!v("how_items_found")) add("warn", "i_how_missing", N(), pmu);
      });
    }
    if (a.full_partial_hyperclean === "full" && skipped) add("warn", "i_full_skipped", { n: skipped });
    return out;
  }
  const counts = (s) => ({
    errors: s.issues.filter((i) => i.level === "error").length,
    warns: s.issues.filter((i) => i.level === "warn").length,
  });

  // ---------- filters / table ----------
  function fillSiteFilter() {
    const sel = $("#f-site");
    const cur = sel.value;
    // Sites with surveys, plus the study sites on the site map (so its links can filter to them).
    const sites = [...new Set([...S.surveys.map((s) => s.attr.site), ...smPoints.map((p) => p.site)].filter(Boolean))].sort();
    sel.innerHTML = `<option value="">${esc(t("f_all"))}</option>` + sites.map((x) => `<option>${esc(x)}</option>`).join("");
    sel.value = cur;
  }
  function filtered() {
    const site = $("#f-site").value, from = $("#f-from").value, to = $("#f-to").value;
    const flag = $("#f-flag").value, text = $("#f-text").value.trim().toLowerCase();
    return S.surveys.filter((s) => {
      const a = s.attr, d = localDate(a.date_time), c = counts(s), qc = a[C.qcFields.status];
      if (site && a.site !== site) return false;
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (flag === "error" && !c.errors) return false;
      if (flag === "warn" && !c.errors && !c.warns) return false;
      if (flag === "clean" && (c.errors || c.warns)) return false;
      if (flag === "unreviewed" && qc) return false;
      if ((flag === "needs_fix" || flag === "approved") && qc !== flag) return false;
      if (text) {
        const hay = [a.plot_id, a.initials, a.site_conditions, a.additional_notes, a[C.qcFields.notes], s.oid].join(" ").toLowerCase();
        if (!hay.includes(text)) return false;
      }
      return true;
    });
  }
  function rowData(s) {
    const a = s.attr, c = counts(s);
    return {
      date: a.date_time || 0, site: a.site || "", plot: a.plot_id || "", initials: a.initials || "",
      pmus: C.pmus.filter((p) => a[`${p}_pmu_monitored`] === "yes").length,
      items: C.pmus.reduce((n, p) => n + s.items[p].length, 0),
      photos: s.photos.length + C.pmus.reduce((n, p) => n + s.items[p].reduce((m, it) => m + it.photos.length, 0), 0),
      errors: c.errors, warns: c.warns, qc: a[C.qcFields.status] || "",
    };
  }
  function render() {
    const list = filtered();
    renderCharts(list);
    const rows = list.map((s) => ({ s, r: rowData(s) }));
    const { key, desc } = S.sort;
    rows.sort((x, y) => (x.r[key] > y.r[key] ? 1 : x.r[key] < y.r[key] ? -1 : 0) * (desc ? -1 : 1));
    document.querySelectorAll("th[data-sort]").forEach((th) => {
      th.classList.toggle("sorted", th.dataset.sort === key);
      th.classList.toggle("desc", th.dataset.sort === key && desc);
    });
    const pill = (n, cls) => `<span class="pill ${n ? cls : "zero"}">${n}</span>`;
    $("#survey-table tbody").innerHTML = rows
      .map(({ s, r }) => `<tr data-oid="${s.oid}" class="${S.selected === s.oid ? "selected" : ""}">
        <td>${esc(localDateTime(s.attr.date_time).replace("T", " "))}</td><td>${esc(r.site)}</td><td>${esc(r.plot)}</td>
        <td>${esc(r.initials)}</td><td class="num">${r.pmus}/${C.pmus.length}</td><td class="num">${r.items}</td>
        <td class="num">${r.photos}</td><td>${pill(r.errors, "err")}</td><td>${pill(r.warns, "warn")}</td>
        <td>${S.qcOn ? (r.qc ? `<span class="pill ${esc(r.qc)}">${esc(statusName(r.qc))}</span>` : "") : "—"}</td></tr>`)
      .join("");
    const withErr = list.filter((s) => counts(s).errors).length;
    const withWarn = list.filter((s) => !counts(s).errors && counts(s).warns).length;
    const reviewed = list.filter((s) => s.attr[C.qcFields.status]).length;
    $("#summary").innerHTML =
      `<span>${t("sum_of", { n: list.length, total: S.surveys.length })}</span>` +
      `<span>${t("sum_err", { n: withErr })}</span><span>${t("sum_warn", { n: withWarn })}</span>` +
      `<span>${t("sum_clean", { n: list.length - withErr - withWarn })}</span>` +
      `<span>${S.qcOn ? t("sum_reviewed", { n: reviewed }) : t("sum_no_qc")}</span>` +
      (dirtyCount() ? `<span>${t("sum_unsaved", { n: dirtyCount() })}</span>` : "") +
      (S.canEdit ? "" : `<span>${esc(t("sum_readonly"))}</span>`);
    drawMap(list);
    if (S.tab === "map") { drawSiteMap(); if (S.smSel == null) renderSiteDetail(); }
  }
  document.querySelectorAll("th[data-sort]").forEach((th) =>
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      S.sort = { key: k, desc: S.sort.key === k ? !S.sort.desc : k === "date" || k === "errors" || k === "warns" };
      render();
    }),
  );
  ["#f-site", "#f-from", "#f-to", "#f-flag", "#f-text"].forEach((id) => $(id).addEventListener("input", render));
  $("#survey-table tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-oid]");
    if (tr) select(Number(tr.dataset.oid), true);
  });
  $("#refresh-btn").addEventListener("click", async () => {
    if (dirtyCount() && !confirm(t("confirm_reload"))) return;
    S.edits = {};
    await loadData();
    render();
    if (S.selected) renderDetail();
    toast(t("reloaded"));
  });
  $("#export-btn").addEventListener("click", () => {
    const lines = [["objectid", "date", "site", "plot", "initials", "level", "pmu", "issue"]];
    for (const s of filtered())
      for (const i of s.issues)
        lines.push([s.oid, localDateTime(s.attr.date_time), s.attr.site, s.attr.plot_id, s.attr.initials, i.level, i.pmu || "", i.text()]);
    const csv = lines.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `mprove-qc-issues-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  });

  // ---------- map ----------
  function initMap() {
    if (S.view) return;
    S.gfx = new GraphicsLayer();
    S.view = new MapView({ container: "map", map: new EsriMap({ basemap: "hybrid", layers: [S.gfx] }), center: [115.2, -8.7], zoom: 11 });
    S.view.on("click", async (e) => {
      const hit = await S.view.hitTest(e, { include: [S.gfx] });
      const g = hit.results[0] && hit.results[0].graphic;
      if (g) select(g.attributes.oid, false);
    });
    S.firstDraw = true;
  }
  // 0,0 means the phone had no GPS fix; those surveys are flagged, not mapped.
  const hasLocation = (s) => !!s.geom && !(s.geom.x === 0 && s.geom.y === 0);
  const inProjectArea = (s) => {
    const b = C.projectArea;
    return !b || (s.geom.x >= b.xmin && s.geom.x <= b.xmax && s.geom.y >= b.ymin && s.geom.y <= b.ymax);
  };
  function colorFor(s) {
    const c = counts(s), qc = s.attr[C.qcFields.status];
    if (qc === "approved") return ["#389abd", "#fafbf9"];
    if (c.errors) return ["#e14a00", "#fafbf9"];
    if (c.warns) return ["#d9a400", "#20211f"];
    return ["#fafbf9", "#102e35"];
  }
  function drawMap(list) {
    if (!S.gfx) return;
    S.gfx.removeAll();
    const mapped = list.filter(hasLocation);
    const gs = mapped.map((s) => {
      const [fill, line] = colorFor(s), sel = s.oid === S.selected;
      return new Graphic({
        geometry: { type: "point", x: s.geom.x, y: s.geom.y, spatialReference: { wkid: 4326 } },
        attributes: { oid: s.oid },
        symbol: { type: "simple-marker", size: sel ? 16 : 10, color: fill, outline: { color: sel ? "#e14a00" : line, width: sel ? 3 : 1.2 } },
      });
    });
    S.gfx.addMany(gs);
    if (S.firstDraw && gs.length) {
      S.firstDraw = false;
      const inArea = gs.filter((g, i) => inProjectArea(mapped[i]));
      const b = C.projectArea;
      const target = inArea.length ? inArea : b ? { type: "extent", ...b, spatialReference: { wkid: 4326 } } : gs;
      S.view.when(() => S.view.goTo(target, { animate: false }).catch(() => {}));
    }
  }

  // ---------- site map tab ----------
  // Points come from the site coordinates spreadsheet (site-points.js, built by
  // tools/build_site_points.py). Hover shows every spreadsheet column; clicking a point
  // shows the latest survey's photos and links that filter the other tabs to its site.
  const SP = window.QC_SITE_POINTS || { columns: [], rows: [] };
  // Plot IDs are written P01 in the spreadsheet and may be P1 in surveys: compare without zero padding.
  const canonPlot = (id) => String(id || "").trim().toUpperCase().replace(/_P0*(\d+)$/, "_P$1");
  const SM_SYM = {
    comp_r: { style: "circle", color: "#389abd", outline: "#fafbf9", size: 11 },
    comp_s: { style: "circle", color: "#fafbf9", outline: "#389abd", size: 11, width: 3 },
    control: { style: "square", color: "#20211f", outline: "#fafbf9", size: 10 },
    lean: { style: "diamond", color: "#fafbf9", outline: "#102e35", size: 13 },
    kauffman: { style: "triangle", color: "#d9a400", outline: "#20211f", size: 11 },
    entry: { style: "x", color: "#fafbf9", outline: "#fafbf9", size: 11, width: 3 },
    edna: { style: "circle", color: "#102e35", outline: "#8fd3e8", size: 9, width: 2 },
    other: { style: "circle", color: "#939393", outline: "#fafbf9", size: 8 },
  };
  function pointType(r) {
    const k = String(r.Initial || "").toLowerCase();
    if (/control/.test(k)) return "control";
    if (/^comprehensive/.test(k)) return /^sa$/i.test(r.Species) ? "comp_s" : "comp_r";
    if (/^lean/.test(k)) return "lean";
    if (/^kauf+man/.test(k)) return "kauffman";
    if (/^entry/.test(k)) return "entry";
    if (/^edna/.test(k)) return "edna";
    return "other";
  }
  const smPoints = SP.rows.map((r, i) => ({
    i, r, type: pointType(r),
    site: (/^([A-Z]+)_/.exec(r.Code || "") || [])[1] || String(r.Initial || "").trim().split(/\s+/).pop(),
  }));
  const isPlotPoint = (p) => ["comp_r", "comp_s", "control", "lean"].includes(p.type) && !!p.r.Code;
  const siteLabel = (code) => ((C.sites || []).find((s) => s.code === code) || {}).name || code;
  const rgba = (hex, a) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(a);
  const surveyCode = (code) => (C.sitePlotAliases || {})[code] || code;
  const designPlots = new Set((C.studyPlots || []).map(canonPlot));
  function surveysAt(code) {
    const k = canonPlot(surveyCode(code));
    return S.surveys.filter((s) => canonPlot(s.attr.plot_id) === k).sort((a, b) => (b.attr.date_time || 0) - (a.attr.date_time || 0));
  }
  function surveyLine(p) {
    if (!isPlotPoint(p)) return "";
    const sv = surveysAt(p.r.Code);
    const v = sv.length ? t("sm_surveys_n", { n: sv.length, date: localDate(sv[0].attr.date_time) }) : t("sm_no_surveys");
    return `<tr><td>${esc(t("sm_surveys"))}</td><td>${esc(v)}</td></tr>`;
  }
  // Spreadsheet problems worth seeing on the map: codes the design doesn't have, zone typos.
  function pointWarnings(p) {
    const out = [], code = p.r.Code;
    if (!code) return "";
    if (isPlotPoint(p) && !designPlots.has(canonPlot(surveyCode(code)))) out.push(t("sm_not_design"));
    else if (["comp_r", "control"].includes(p.type) && C.hyperclean) {
      // The sheet's HyperClean controls should be the design's controls, and vice versa.
      const isCtl = (C.hyperclean.rhizControl || []).map(canonPlot).includes(canonPlot(surveyCode(code)));
      if (isCtl !== (p.type === "control")) out.push(t(isCtl ? "sm_hc_design_ctl" : "sm_hc_sheet_ctl"));
    }
    const z = /_Z(\d)/.exec(code);
    if (z && p.r.Zone !== "" && String(p.r.Zone) !== z[1]) out.push(t("sm_zone_mismatch", { zone: p.r.Zone }));
    if (surveyCode(code) !== code) out.push(t("sm_alias", { code: surveyCode(code) }));
    return out.map((w) => `<tr class="sm-warn"><td>⚠</td><td>${esc(w)}</td></tr>`).join("");
  }
  const sheetRows = (p) => SP.columns.map((c) => `<tr><td>${esc(c)}</td><td>${esc(p.r[c] ?? "")}</td></tr>`).join("");
  const tipHtml = (p) =>
    `<div class="sm-tip"><b>${esc(p.r.Code || p.r.Initial)}</b><table><tr><td>${esc(t("sm_type"))}</td><td>${esc(t("sm_type_" + p.type))}</td></tr>` +
    `<tr><td>${esc(t("sm_site"))}</td><td>${esc(siteLabel(p.site))}</td></tr>${sheetRows(p)}${surveyLine(p)}${pointWarnings(p)}</table></div>`;

  function initSiteMap() {
    if (S.smView) return;
    S.smGfx = new GraphicsLayer();
    S.smLabels = new GraphicsLayer({ minScale: 4000 }); // plot codes appear once zoomed in
    S.smView = new MapView({
      container: "site-map",
      map: new EsriMap({ basemap: "hybrid", layers: [S.smGfx, S.smLabels] }),
      center: [115.2, -8.73], zoom: 14,
    });
    let shown = null, busy = false;
    S.smView.on("pointer-move", (e) => {
      if (busy) return;
      busy = true;
      S.smView.hitTest(e, { include: [S.smGfx] }).then((hit) => {
        busy = false;
        const g = hit.results[0] && hit.results[0].graphic;
        S.smView.container.style.cursor = g ? "pointer" : "";
        if (!g) { $("#tip").hidden = true; shown = null; return; }
        if (g.attributes.i !== shown) { shown = g.attributes.i; $("#tip").innerHTML = tipHtml(smPoints[shown]); }
        $("#tip").hidden = false;
      }).catch(() => (busy = false));
    });
    S.smView.on("pointer-leave", () => { $("#tip").hidden = true; shown = null; });
    S.smView.on("click", async (e) => {
      const hit = await S.smView.hitTest(e, { include: [S.smGfx] });
      const g = hit.results[0] && hit.results[0].graphic;
      if (!g) return;
      S.smSel = g.attributes.i;
      drawSiteMap();
      renderSiteDetail();
    });
    S.smFirst = true;
  }
  function drawSiteMap() {
    if (!S.smGfx) return;
    const site = $("#f-site").value;
    S.smGfx.removeAll();
    S.smLabels.removeAll();
    const gs = [], labels = [];
    let selG = null;
    for (const p of smPoints) {
      const sym = SM_SYM[p.type], sel = p.i === S.smSel, dim = site && p.site !== site;
      const geometry = { type: "point", x: p.r.Lon, y: p.r.Lat, spatialReference: { wkid: 4326 } };
      const g = new Graphic({
        geometry, attributes: { i: p.i },
        symbol: {
          type: "simple-marker", style: sym.style, size: sel ? sym.size + 6 : sym.size,
          color: rgba(sym.color, dim ? 0.25 : 1),
          outline: { color: sel ? "#e14a00" : rgba(sym.outline, dim ? 0.3 : 1), width: sel ? 3 : sym.width || 1.2 },
        },
      });
      if (sel) selG = g; else gs.push(g);
      if (p.r.Code && !dim)
        labels.push(new Graphic({ geometry, symbol: { type: "text", text: p.r.Code, color: "#fafbf9", haloColor: "#102e35", haloSize: 1.5, yoffset: -15, font: { size: 9 } } }));
    }
    if (selG) gs.push(selG); // drawn last, on top
    S.smGfx.addMany(gs);
    S.smLabels.addMany(labels);
    // Fit all points the first time, and the chosen site's points when the Site filter changes.
    if (S.smFirst || site !== S.smSite) {
      const target = gs.filter((g) => !site || smPoints[g.attributes.i].site === site);
      if (target.length) S.smView.when(() => S.smView.goTo(target, { animate: !S.smFirst }).catch(() => {}));
      S.smFirst = false;
      S.smSite = site;
    }
  }
  function symSvg(type) {
    const s = SM_SYM[type], f = s.color, o = s.outline, w = s.width || 1.5;
    const shape = {
      circle: `<circle cx="8" cy="8" r="5.5" fill="${f}" stroke="${o}" stroke-width="${w}"/>`,
      square: `<rect x="3" y="3" width="10" height="10" fill="${f}" stroke="${o}" stroke-width="${w}"/>`,
      diamond: `<path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill="${f}" stroke="${o}" stroke-width="${w}"/>`,
      triangle: `<path d="M8 2 14 13.5H2Z" fill="${f}" stroke="${o}" stroke-width="${w}"/>`,
      x: `<path d="M3 3 13 13M13 3 3 13" stroke="#102e35" stroke-width="3"/>`,
    }[s.style];
    return `<svg class="sm-sym" viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="3" fill="#5f7d74"/>${shape}</svg>`;
  }
  function renderSiteDetail() {
    const el = $("#site-detail"), site = $("#f-site").value;
    const p = smPoints[S.smSel];
    if (!p) {
      const n = {};
      for (const q of smPoints) n[q.type] = (n[q.type] || 0) + 1;
      el.innerHTML = `<div class="section"><p>${esc(t("sm_pick"))}</p></div>
        <div class="section"><h3>${esc(t("sm_legend_h"))}</h3><ul class="sm-legend">${Object.keys(SM_SYM).filter((k) => n[k])
          .map((k) => `<li>${symSvg(k)}<span>${esc(t("sm_type_" + k))}</span><span class="n">${n[k]}</span></li>`).join("")}</ul>
        <p class="sm-note">${esc(t("sm_source", { n: smPoints.length, file: SP.source || "", date: SP.built || "" }))}</p>
        ${site ? `<p class="sm-note">${esc(t("sm_dim", { site: siteLabel(site) }))}</p>` : ""}</div>`;
      return;
    }
    const sv = isPlotPoint(p) ? surveysAt(p.r.Code) : [], latest = sv[0], sl = siteLabel(p.site);
    let h = `<div class="detail-head"><h2>${esc(p.r.Code || p.r.Initial)} · ${esc(sl)}</h2>
      <div class="meta">${esc(t("sm_type_" + p.type))}</div>
      <div class="save-bar"><button type="button" class="linkish" data-sm="back">${esc(t("sm_back"))}</button></div></div>`;
    h += `<div class="section"><h3>${esc(t("sm_sheet_h"))}</h3><table class="readonly">${sheetRows(p)}${surveyLine(p)}${pointWarnings(p)}</table></div>`;
    h += `<div class="section sm-actions">
      <button type="button" class="secondary" data-sm="review">${esc(t("sm_show_review", { site: sl }))}</button>
      <button type="button" class="secondary" data-sm="charts">${esc(t("sm_show_charts", { site: sl }))}</button>
      ${latest ? `<button type="button" class="secondary" data-sm="plot">${esc(t("sm_show_plot"))}</button>` : ""}</div>`;
    if (latest)
      h += `<div class="section"><h3>${esc(t("sm_photos_h", { date: localDate(latest.attr.date_time) }))}</h3>${
        latest.photos.length ? photoGrid(C.surveyLayerId, latest.oid, latest.photos) : `<p class="readonly">${esc(t("sm_no_photos"))}</p>`}</div>`;
    el.innerHTML = h;
  }
  $("#site-detail").addEventListener("click", (e) => {
    const img = e.target.closest("img[data-full]");
    if (img) return lightbox(img.dataset.full, img.alt);
    const b = e.target.closest("[data-sm]");
    if (!b) return;
    if (b.dataset.sm === "back") { S.smSel = null; drawSiteMap(); renderSiteDetail(); return; }
    const p = smPoints[S.smSel];
    if (!p) return;
    // Site links filter to exactly that site; the plot link also searches for the plot ID as the surveys write it.
    $("#f-site").value = p.site;
    $("#f-text").value = b.dataset.sm === "plot" ? surveysAt(p.r.Code)[0].attr.plot_id : "";
    showTab(b.dataset.sm === "charts" ? "charts" : "review");
    toast(t("sm_filtered", { site: siteLabel(p.site) }));
  });

  // ---------- detail panel ----------
  function select(oid, zoom) {
    S.selected = oid;
    render();
    renderDetail();
    const s = S.byOid.get(oid);
    if (zoom && s && hasLocation(s) && S.view) S.view.goTo({ center: [s.geom.x, s.geom.y], zoom: Math.max(S.view.zoom, 16) }).catch(() => {});
    const tr = document.querySelector(`tr[data-oid="${oid}"]`);
    if (tr) tr.scrollIntoView({ block: "nearest" });
  }
  const editKey = (layerId, oid) => `${layerId}:${oid}`;
  const dirtyCount = () => Object.keys(S.edits).length;
  function current(layerId, oid, attr, field) {
    const e = S.edits[editKey(layerId, oid)];
    return e && field in e ? e[field] : attr[field];
  }
  function hiddenField(f) {
    return (
      f.type === "esriFieldTypeOID" || f.type === "esriFieldTypeGlobalID" || SYSTEM.has(f.name) ||
      C.hiddenFields.includes(f.name) || /(^note_|_note$)/.test(f.name) || QCF.includes(f.name)
    );
  }
  function inputFor(layerId, oid, attr, f, label) {
    const val = current(layerId, oid, attr, f.name);
    const changed = S.edits[editKey(layerId, oid)] && f.name in S.edits[editKey(layerId, oid)];
    const data = `data-layer="${layerId}" data-oid="${oid}" data-field="${esc(f.name)}"`;
    const base = f.name.replace(PMU_SUFFIX, "");
    const long = label.length > 60 ? " long" : "";
    let ctl;
    if (C.multiSelect[base]) {
      const chosen = new Set(String(val || "").split(",").filter(Boolean));
      const opts = [...C.multiSelect[base], ...[...chosen].filter((c) => !C.multiSelect[base].includes(c))];
      ctl = `<div class="checks ${changed ? "changed" : ""}" ${data} data-multi="1">${opts
        .map((o) => `<label><input type="checkbox" value="${esc(o)}" ${chosen.has(o) ? "checked" : ""}/>${esc(choiceName(f.name, o, pretty(o)))}</label>`)
        .join("")}</div>`;
      return `<div class="field${long}"><span>${esc(label)}</span>${ctl}</div>`;
    }
    if (f.domain && f.domain.codedValues) {
      ctl = `<select ${data}><option value=""></option>${f.domain.codedValues
        .map((c) => `<option value="${esc(c.code)}" ${String(c.code) === String(val ?? "") ? "selected" : ""}>${esc(choiceName(f.name, c.code, c.name))}</option>`)
        .join("")}</select>`;
    } else if (f.type === "esriFieldTypeDate") {
      ctl = isDateTimeField(f)
        ? `<input type="datetime-local" ${data} data-kind="datetime" value="${esc(localDateTime(val))}"/>`
        : `<input type="date" ${data} data-kind="date" value="${esc(localDate(val))}"/>`;
    } else if (/Integer|Double|Single/.test(f.type)) {
      ctl = `<input type="number" ${data} data-kind="${/Integer/.test(f.type) ? "int" : "num"}" value="${esc(val ?? "")}"/>`;
    } else if ((f.length || 0) > 255) {
      ctl = `<textarea ${data}>${esc(val ?? "")}</textarea>`;
    } else {
      ctl = `<input type="text" ${data} value="${esc(val ?? "")}"/>`;
    }
    return `<label class="field${long} ${changed ? "changed" : ""}"><span>${esc(label)}</span>${ctl}</label>`;
  }
  function photoGrid(layerId, oid, photos) {
    if (!photos.length) return "";
    return `<div class="photos">${photos
      .map((p) => {
        const cap = p.keywords ? photoName(p.keywords.replace(PMU_SUFFIX, "")) : p.name || "";
        return `<figure><img loading="lazy" alt="${esc(cap)}" data-full="${esc(attUrl(layerId, oid, p.id))}" src="${esc(attUrl(layerId, oid, p.id))}"/><figcaption>${esc(cap)}</figcaption></figure>`;
      })
      .join("")}</div>`;
  }
  // The survey's own question text, in the chosen language when the form has it.
  const fieldLabel = (f) =>
    fromForm(FL.fields[f.name]) || (I.has("field_" + f.name) ? t("field_" + f.name) : (f.alias || f.name).trim());

  function renderDetail() {
    const s = S.byOid.get(S.selected);
    const el = $("#detail");
    if (!s) { el.innerHTML = `<p class="empty">${esc(t("pick"))}</p>`; return; }
    const L = C.surveyLayerId, meta = S.layers[L], a = s.attr;
    const pmuRe = new RegExp(`_(${C.pmus.join("|")})$`);
    const surveyFields = meta.fields.filter((f) => !hiddenField(f) && !pmuRe.test(f.name));
    const c = counts(s);

    let h = `<div class="detail-head"><h2>${esc(a.plot_id || t("no_plot"))} · ${esc(a.site || "")}</h2>
      <div class="meta">${esc(localDateTime(a.date_time).replace("T", " "))} (${esc(C.timeZone)}) · ${esc(a.initials || "")} · ${esc(t("survey_no", { n: s.oid }))}</div>
      <div class="save-bar"><button class="cta" id="save-btn" ${dirtyCount() ? "" : "disabled"}>${esc(t("save"))}</button>
      <button class="secondary" id="discard-btn" ${dirtyCount() ? "" : "disabled"}>${esc(t("discard"))}</button>
      <span class="dirty">${dirtyCount() ? esc(t("changed_n", { n: dirtyCount() })) : ""}</span></div></div>`;

    h += `<div class="section"><h3>${esc(t("checks_h"))} <span class="tag">${esc(t("checks_tag", { e: c.errors, w: c.warns }))}</span></h3><ul class="issues">${
      s.issues.length
        ? s.issues.map((i) => `<li class="${i.level}">${esc(i.text())}</li>`).join("")
        : `<li class="none">${esc(t("no_issues"))}</li>`
    }</ul></div>`;

    if (S.qcOn) {
      const st = current(L, s.oid, a, C.qcFields.status);
      const rv = a[C.qcFields.reviewer], rd = a[C.qcFields.date];
      const tag = (st ? statusName(st) : t("not_reviewed")) + (rv ? t("review_by", { user: rv }) : "") + (rd ? t("review_on", { date: localDate(rd) }) : "");
      h += `<div class="section"><h3>${esc(t("review_h"))} <span class="tag">${esc(tag)}</span></h3>
        ${inputFor(L, s.oid, a, meta.fields.find((f) => f.name === C.qcFields.notes), t("review_notes"))}
        <div class="save-bar">${C.qcStatuses.map((q) => `<button class="secondary" data-review="${esc(q)}">${esc(I.has("mark_" + q) ? t("mark_" + q) : q)}</button>`).join("")}
        ${st ? `<button class="secondary" data-review="">${esc(t("clear_review"))}</button>` : ""}</div></div>`;
    } else {
      h += `<div class="section"><h3>${esc(t("review_h"))}</h3><p class="readonly">${esc(t("review_off", { fields: QCF.join(", ") }))}</p></div>`;
    }

    const byWho = (when, who) => esc(t("by_who", { when: localDateTime(when).replace("T", " "), who: who || t("public_form") }));
    h += `<div class="section"><h3>${esc(t("survey_h"))}</h3>${surveyFields.map((f) => inputFor(L, s.oid, a, f, fieldLabel(f))).join("")}
      <table class="readonly"><tr><td>${esc(t("location"))}</td><td>${s.geom ? `${s.geom.y.toFixed(6)}, ${s.geom.x.toFixed(6)}` : esc(t("none"))}</td></tr>
      <tr><td>${esc(t("submitted"))}</td><td>${byWho(a.CreationDate, a.Creator)}</td></tr>
      <tr><td>${esc(t("last_edited"))}</td><td>${byWho(a.EditDate, a.Editor)}</td></tr></table>
      ${photoGrid(L, s.oid, s.photos.filter((p) => !pmuRe.test(p.keywords || "")))}</div>`;

    h += `<div class="section"><h3>${esc(t("pmus_h"))}</h3>`;
    for (const pmu of C.pmus) {
      const mon = current(L, s.oid, a, `${pmu}_pmu_monitored`);
      const pf = meta.fields.filter((f) => !hiddenField(f) && f.name.endsWith("_" + pmu));
      const photos = s.photos.filter((p) => (p.keywords || "").endsWith("_" + pmu));
      const tid = S.tables[pmu];
      const items = s.items[pmu];
      h += `<div class="pmu-block ${mon === "no" ? "skipped" : ""}"><h4><span>${esc(pmuName(pmu))}</span><span class="tag">${esc(t("pmu_tag", { items: items.length, photos: photos.length }))}</span></h4>
        ${pf.map((f) => inputFor(L, s.oid, a, f, fieldLabel(f))).join("")}
        ${photoGrid(L, s.oid, photos)}`;
      items.forEach((it, i) => {
        const tf = S.layers[tid].fields.filter((f) => !hiddenField(f));
        h += `<div class="item"><div class="item-title"><span>${esc(t("item_n", { n: i + 1 }))}</span><span>#${it.oid}</span></div>
          ${tf.map((f) => inputFor(tid, it.oid, it.attr, f, fieldLabel(f))).join("")}
          ${photoGrid(tid, it.oid, it.photos)}</div>`;
      });
      h += `</div>`;
    }
    h += `</div>`;
    el.innerHTML = h;
    if (!S.canEdit) {
      el.querySelectorAll("input, select, textarea").forEach((x) => (x.disabled = true));
      el.querySelectorAll("#save-btn, #discard-btn, [data-review], .dirty").forEach((x) => x.remove());
      el.querySelector(".detail-head").insertAdjacentHTML("beforeend", `<p class="readonly-note">${esc(t("edit_readonly_note"))}</p>`);
    }
  }

  // Edits: one delegated listener for every input in the panel.
  function setEdit(layerId, oid, field, value) {
    const L = Number(layerId), O = Number(oid), k = editKey(L, O);
    const orig = L === C.surveyLayerId ? S.byOid.get(O).attr : findItem(L, O).attr;
    const blank = (x) => x == null || x === "";
    const same = (orig[field] ?? null) === (value ?? null) || (blank(orig[field]) && blank(value));
    S.edits[k] = S.edits[k] || {};
    if (same) delete S.edits[k][field]; else S.edits[k][field] = value;
    if (!Object.keys(S.edits[k]).length) delete S.edits[k];
  }
  function findItem(layerId, oid) {
    for (const s of S.surveys) for (const p of C.pmus) for (const it of s.items[p]) if (it.layerId === layerId && it.oid === oid) return it;
    throw new Error("Record not found");
  }
  $("#detail").addEventListener("change", (e) => {
    const t = e.target;
    const host = t.closest("[data-field]");
    if (!host) return;
    const { layer, oid, field } = host.dataset;
    let v;
    if (host.dataset.multi) {
      v = [...host.querySelectorAll("input:checked")].map((x) => x.value).join(",") || null;
    } else if (t.dataset.kind === "datetime") {
      v = localToUtc(t.value);
    } else if (t.dataset.kind === "date") {
      if (!t.value) v = null;
      else {
        // Keep the stored time of day; change only the calendar date.
        const rec = Number(layer) === C.surveyLayerId ? S.byOid.get(Number(oid)).attr : findItem(Number(layer), Number(oid)).attr;
        const old = rec[field];
        const newMid = localToUtc(t.value + "T00:00");
        v = old == null ? newMid : newMid + (old - localToUtc(localDate(old) + "T00:00"));
      }
    } else if (t.dataset.kind === "int" || t.dataset.kind === "num") {
      v = t.value === "" ? null : Number(t.value);
      if (t.dataset.kind === "int" && v != null) v = Math.round(v);
    } else {
      // Survey123 stores blank text answers as "", so clear to "" rather than null.
      v = t.value;
    }
    setEdit(layer, oid, field, v);
    renderDetail();
    render();
  });
  $("#detail").addEventListener("click", async (e) => {
    const img = e.target.closest("img[data-full]");
    if (img) return lightbox(img.dataset.full, img.alt);
    if (e.target.id === "save-btn") return save();
    if (e.target.id === "discard-btn") { S.edits = {}; renderDetail(); render(); return; }
    const rv = e.target.closest("[data-review]");
    if (rv) {
      const L = C.surveyLayerId, oid = S.selected;
      const clear = rv.dataset.review === "";
      if (clear && !confirm(t("confirm_clear"))) return;
      setEdit(L, oid, C.qcFields.status, clear ? null : rv.dataset.review);
      if (S.layers[L].fields.some((f) => f.name === C.qcFields.reviewer)) setEdit(L, oid, C.qcFields.reviewer, clear ? null : S.user.username);
      if (S.layers[L].fields.some((f) => f.name === C.qcFields.date)) setEdit(L, oid, C.qcFields.date, clear ? null : Date.now());
      await save();
    }
  });

  async function save() {
    if (!dirtyCount() || !S.canEdit) return;
    const groups = {};
    for (const [k, attrs] of Object.entries(S.edits)) {
      const [lid, oid] = k.split(":").map(Number);
      (groups[lid] ||= []).push({ attributes: { [S.layers[lid].objectIdField]: oid, ...attrs } });
    }
    const edits = Object.entries(groups).map(([id, updates]) => ({ id: Number(id), updates }));
    const btn = $("#save-btn");
    if (btn) { btn.disabled = true; btn.textContent = t("saving"); }
    try {
      const r = await esriRequest(`${C.serviceUrl}/applyEdits`, {
        method: "post", responseType: "json",
        query: { f: "json", edits: JSON.stringify(edits), rollbackOnFailure: true },
      });
      if (r.data.error) throw new Error(r.data.error.message);
      const failed = (r.data || []).flatMap((l) => (l.updateResults || []).filter((u) => !u.success).map((u) => u.error && u.error.description));
      if (failed.length) throw new Error(failed.join("; ") || "Some updates failed");
      for (const [k, attrs] of Object.entries(S.edits)) {
        const [lid, oid] = k.split(":").map(Number);
        Object.assign(lid === C.surveyLayerId ? S.byOid.get(oid).attr : findItem(lid, oid).attr, attrs);
      }
      const n = dirtyCount();
      S.edits = {};
      computeAllIssues();
      toast(t("saved_n", { n }));
    } catch (e) {
      toast(t("save_failed", { error: e.message }), true);
    }
    renderDetail();
    render();
  }

  // ---------- misc UI ----------
  function lightbox(src, cap) {
    const d = document.createElement("div");
    d.className = "lightbox";
    d.innerHTML = `<img src="${esc(src)}" alt=""/><div>${esc(cap)}</div>`;
    d.addEventListener("click", () => d.remove());
    document.body.appendChild(d);
  }
  let toastTimer;
  function toast(msg, isErr) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast" + (isErr ? " error" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), isErr ? 8000 : 3000);
  }
  window.addEventListener("beforeunload", (e) => {
    if (dirtyCount()) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---------- language switch ----------
  function renderUser() {
    if (S.user) $("#user").innerHTML = `<span>${esc(S.user.fullName || S.user.username)}</span><button id="signout">${esc(t("sign_out"))}</button>`;
  }
  intl.setLocale(I.lang); // ArcGIS map controls
  I.onChange((lang) => {
    intl.setLocale(lang);
    renderUser();
    renderEditState();
    if (S.signinMsg) $("#signin-msg").textContent = S.signinMsg();
    if (!S.surveys.length) return;
    fillSiteFilter();
    render();
    renderDetail();
    if (S.smView) renderSiteDetail();
  });

  // Exposed for debugging in the browser console only.
  window.qcApp = { S, esriId, start, computeAllIssues, sitePoint: (i) => { S.smSel = i; drawSiteMap(); renderSiteDetail(); } };
  init();
});
