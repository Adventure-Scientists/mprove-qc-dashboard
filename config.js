// M-PROVE QC dashboard settings. Nothing in this file is secret:
// the OAuth client ID is public by design (sign-in uses PKCE, no client secret).
window.QC_CONFIG = {
  // Organization portal people sign in to.
  portalUrl: "https://advsci.maps.arcgis.com",

  // Client ID of the OAuth 2.0 credentials item registered in ArcGIS Online
  // (Content → New item → Developer credentials → OAuth 2.0 credentials).
  // Its redirect URLs must include every address the app is served from.
  // Item: "M-PROVE QC Dashboard sign-in" (created 2026-12-14; redirect URL http://localhost:8765).
  appId: "a9pe9GXEoKGby5rF",

  // Feature service the app reads and edits. Point this at a QC hosted view
  // (Query + Update, shared to the QC group) so non-admins can use it; see README.
  // "M-PROVE QC view" (item 38bcf6acd09849a9b093f3179bacced5): view of the live
  // survey service, query + attribute updates only, shared with "M-PROVE QC Reviewers".
  serviceUrl: "https://services5.arcgis.com/jnYf2Emqbv8T64a0/arcgis/rest/services/M-PROVE_QC_view/FeatureServer",
  surveyLayerId: 0,

  // PMU names: suffix of the per-PMU fields on the survey layer, and of the
  // repeat tables named plastic_observation_<pmu>.
  pmus: ["reference", "north", "east", "south", "west"],

  // Times are stored in UTC; show and edit them in the field sites' local time.
  timeZone: "Asia/Makassar",

  // Survey123 select_multiple fields in the repeat tables (base name, no PMU suffix).
  multiSelect: {
    item_size: ["under_0.5", "0.5_2.5", "2.5_5", "5_10", "10_20", "20+"],
    how_items_found: ["surface_unattached", "surface_attached", "partially_buried", "trapped_or_entangled"],
  },

  // Photos each monitored PMU should have (attachment keywords; {pmu} is replaced).
  expectedPhotos: {
    all: ["sky_view_canopy_image_{pmu}", "birdseye_view_ground_image_{pmu}"],
    reference: ["north_photo_reference", "east_photo_reference", "south_photo_reference", "west_photo_reference"],
  },

  // Editing switch. Editing is on when the QC view allows updates; the switch in the top
  // bar turns the view's "Update" capability on or off for everyone. Only these
  // usernames see the switch (changing the view also needs an org admin or its owner).
  editAdmins: ["rjones_advsci"],

  // Review fields on the survey layer. The review panel turns on once these exist
  // (add them to the XLSForm as hidden questions so republishing keeps them).
  qcFields: { status: "qc_status", notes: "qc_notes", reviewer: "qc_reviewer", date: "qc_date" },
  qcStatuses: ["approved", "needs_fix"],

  // The map opens on surveys inside this box (WGS84 degrees, about 25 km around the
  // Benoa Bay sites). Points outside it are still drawn; points at 0,0 are not.
  projectArea: { xmin: 115.05, ymin: -8.85, xmax: 115.4, ymax: -8.6 },

  // ---------- Charts tab (study design: "M-PROVE Final Design Architecture", Nov 2026) ----------
  // Site names and the design's Zone 1 pollution labels (July 2026 site validation).
  sites: [
    { code: "MLP", name: "Mangrove Last Point", level: "high" },
    { code: "PPN", name: "Pura Prapat Nunggal", level: "medium" },
    { code: "BL", name: "Batu Lumbang", level: "low" },
  ],
  // The 68 plot IDs (Appendix C): per site and zone, 3 Rhizophora + 3 Sonneratia
  // comprehensive plots and 1 lean plot. Rhizophora is RA, except Mangrove Last Point
  // Zone 1, which is RM with 8 plots (P4 = extra HyperClean plot, P5–P8 = controls).
  studyPlots: (() => {
    const out = [];
    for (const site of ["MLP", "PPN", "BL"])
      for (const z of [1, 2, 3]) {
        const hc = site === "MLP" && z === 1;
        for (let p = 1; p <= (hc ? 8 : 3); p++) out.push(`${site}_${hc ? "RM" : "RA"}_Z${z}_P${p}`);
        for (let p = 1; p <= 3; p++) out.push(`${site}_SA_Z${z}_P${p}`);
        out.push(`${site}_LEAN_Z${z}`);
      }
    return out;
  })(),
  // HyperClean experiment, Mangrove Last Point Zone 1. Baseline Dec 9–10, first cleanup Dec 11.
  // The chart starts at the baseline; earlier surveys of these plots are left out of it.
  // Baseline was surveyed on Dec 8 (the design doc's backup date for Dec 9–10).
  hyperclean: {
    baseline: "2026-12-08",
    start: "2026-12-11",
    rhizTreatment: ["MLP_RM_Z1_P1", "MLP_RM_Z1_P2", "MLP_RM_Z1_P3", "MLP_RM_Z1_P4"],
    rhizControl: ["MLP_RM_Z1_P5", "MLP_RM_Z1_P6", "MLP_RM_Z1_P7", "MLP_RM_Z1_P8"],
    sonnTreatment: ["MLP_SA_Z1_P1", "MLP_SA_Z1_P2", "MLP_SA_Z1_P3"],
  },
  // The progress chart starts here (routine plastic monitoring, "PLAS", runs Dec 2026 – Nov 2027).
  // Leaves out survey #1 (Nov 25), thought to be a test record.
  monitoringStart: "2026-12-01",
  // Plastic monitoring schedule: every 2 weeks at Mangrove Last Point Zone 1, monthly elsewhere.
  visitDays: { MLP_Z1: 14, other: 31 },
  // Planned PMU observations, Nov 2026 – Aug 2027 (design doc, Table 4).
  pmuTarget: 3900,

  // Site map: plot codes in the coordinates spreadsheet that the surveys write differently.
  // The sheet numbers the Mangrove Last Point Zone 1 Rhizophora plots P01–P03, P07 and P08–P11
  // (controls), while the design and the surveys use P1–P8 (P4 extra treatment, P5–P8 controls).
  // Once the field team confirms which is which, add pairs here, e.g. "MLP_RM_Z1_P08": "MLP_RM_Z1_P5".
  sitePlotAliases: {},

  // Automatic check thresholds.
  checks: {
    earliestDate: "2026-11-01",
    maxItemCount: 200,
    siteRadiusKm: 3,
  },

  // Fields never shown in the edit form (Survey123 notes and system fields).
  hiddenFields: ["language_note", "welcome_note", "page_list_note", "explanation_note"],
};
