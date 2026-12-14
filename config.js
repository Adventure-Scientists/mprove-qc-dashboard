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

  // Review fields on the survey layer. The review panel turns on once these exist
  // (add them to the XLSForm as hidden questions so republishing keeps them).
  qcFields: { status: "qc_status", notes: "qc_notes", reviewer: "qc_reviewer", date: "qc_date" },
  qcStatuses: ["approved", "needs_fix"],

  // The map opens on surveys inside this box (WGS84 degrees, about 25 km around the
  // Benoa Bay sites). Points outside it are still drawn; points at 0,0 are not.
  projectArea: { xmin: 115.05, ymin: -8.85, xmax: 115.4, ymax: -8.6 },

  // Automatic check thresholds.
  checks: {
    earliestDate: "2026-11-01",
    maxItemCount: 200,
    siteRadiusKm: 3,
  },

  // Fields never shown in the edit form (Survey123 notes and system fields).
  hiddenFields: ["language_note", "welcome_note", "page_list_note", "explanation_note"],
};
