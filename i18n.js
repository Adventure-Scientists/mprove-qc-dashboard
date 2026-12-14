/* Dashboard wording in English and Bahasa Indonesia.
 * Survey question and answer labels come from form-labels.js (copied from the
 * Survey123 form); everything else the dashboard says is here.
 * {name} in a string is filled in when it's shown.
 */
window.QC_I18N = (() => {
  const STR = {
    en: {
      title: "M-PROVE Data Quality",
      brand_sub: "DATA QUALITY",
      lang_label: "Language",
      f_site: "Site", f_all: "All", f_from: "From", f_to: "To", f_show: "Show",
      flag_all: "All surveys", flag_error: "Has errors", flag_warn: "Has errors or warnings", flag_clean: "No issues",
      flag_unreviewed: "Not reviewed", flag_needs_fix: "Marked needs fix", flag_approved: "Approved",
      search_ph: "Search plot, initials, notes",
      signin_h: "SIGN IN TO REVIEW M-PROVE DATA",
      signin_p: "Use your ArcGIS account. You'll see and edit only what your account is allowed to.",
      signin_btn: "Sign in with ArcGIS",
      signin_no_app: "This copy of the app has no OAuth client ID yet. Set appId in config.js (see README).",
      signin_no_data: "Signed in as {user}, but the survey data couldn't be read:\n{error}\n\nYour account may not be in the M-PROVE QC Reviewers group yet. Contact Ricky Jones (Adventure Scientists).",
      sign_out: "Sign out",
      confirm_signout: "You have unsaved edits. Sign out anyway?",
      th_date: "Date", th_site: "Site", th_plot: "Plot", th_by: "By", th_pmus: "PMUs", th_items: "Items",
      th_photos: "Photos", th_errors: "Errors", th_warns: "Warnings", th_review: "Review",
      export_btn: "Download issues (CSV)", refresh_btn: "Reload data",
      pick: "Pick a survey on the map or in the table.",
      sum_of: "<b>{n}</b> of {total} surveys", sum_err: "<b>{n}</b> with errors", sum_warn: "<b>{n}</b> with warnings only",
      sum_clean: "<b>{n}</b> with no issues", sum_reviewed: "<b>{n}</b> reviewed", sum_no_qc: "Review fields not set up yet",
      sum_unsaved: "<b>{n}</b> unsaved record(s)",
      confirm_reload: "Reloading discards unsaved edits. Continue?",
      reloaded: "Data reloaded",
      no_plot: "No plot", survey_no: "survey #{n}",
      save: "Save changes", saving: "Saving…", discard: "Discard", changed_n: "{n} record(s) changed",
      checks_h: "Automatic checks", checks_tag: "{e} errors · {w} warnings", no_issues: "No issues found",
      review_h: "Review", not_reviewed: "Not reviewed", review_by: " by {user}", review_on: " on {date}",
      review_notes: "Review notes",
      status_approved: "Approved", status_needs_fix: "Needs fix",
      mark_approved: "Mark approved and save", mark_needs_fix: "Mark needs fix and save",
      clear_review: "Clear review", confirm_clear: "Clear the review status for this survey?",
      review_off: "Review status isn't stored yet. Add hidden questions named {fields} to the survey (see README) and this panel will let reviewers approve or flag surveys.",
      survey_h: "Survey", location: "Location", none: "none", submitted: "Submitted", last_edited: "Last edited",
      by_who: "{when} by {who}", public_form: "public form",
      pmus_h: "PMUs", pmu_tag: "{items} item record(s) · {photos} photo(s)", item_n: "Item {n}",
      saved_n: "Saved {n} record(s)",
      save_failed: "Save failed: {error}. Your account may not have edit rights on this layer.",
      // PMU names as the survey uses them
      pmu_reference: "Reference PMU", pmu_north: "North PMU", pmu_east: "East PMU", pmu_south: "South PMU", pmu_west: "West PMU",
      pmu_short_reference: "Reference", pmu_short_north: "North", pmu_short_east: "East", pmu_short_south: "South", pmu_short_west: "West",
      // Photo captions (attachment keywords)
      photo_north_photo: "North photo", photo_east_photo: "East photo", photo_south_photo: "South photo", photo_west_photo: "West photo",
      photo_sky_view_canopy_image: "Sky view (canopy)", photo_birdseye_view_ground_image: "Bird's-eye view (ground)",
      photo_additional_photos: "Additional photo", photo_image_other_waste: "Other plastic photo",
      // Questions not in the current form file
      field_date_plot_last_cleaned: "When was the last time this plot was cleaned?",
      // Automatic checks
      i_site_missing: "Site is missing",
      i_plot_missing: "Plot is missing",
      i_plot_site: "Plot {plot} doesn't belong to site {site}",
      i_date_missing: "Survey date is missing",
      i_date_future: "Survey date is in the future",
      i_date_early: "Survey date is before {date}",
      i_cleaned_after: "Plot last cleaned after the survey date",
      i_no_location: "No location recorded",
      i_far: "Location is {km} km from the other {site} surveys",
      i_dup: "Same plot and day as survey {list}",
      i_mon_missing: "{pmu}: not answered whether it was monitored",
      i_skip_reason: "{pmu} skipped with no reason given",
      i_skip_items: "{pmu} marked not monitored but has {n} item record(s)",
      i_cov_missing: "{pmu}: plastic coverage % missing",
      i_cov_range: "{pmu}: coverage {cov}% is outside 0–100",
      i_cov_no_items: "{pmu}: coverage {cov}% but no items recorded",
      i_items_no_cov: "{pmu}: {n} item record(s) but coverage 0%",
      i_photos_missing: "{pmu}: missing photo(s): {list}",
      i_item: "{pmu} item {n}",
      i_type_missing: "{item}: plastic type missing",
      i_other_desc: "{item}: \"other\" with no description",
      i_count_missing: "{item}: count missing",
      i_count_low: "{item}: count is {c}",
      i_count_high: "{item}: count {c} is unusually high",
      i_size_missing: "{item}: size missing",
      i_how_missing: "{item}: \"how found\" missing",
      i_full_skipped: "Marked a full PMU series but {n} PMU(s) were skipped",
    },
    id: {
      title: "Kualitas Data M-PROVE",
      brand_sub: "KUALITAS DATA",
      lang_label: "Bahasa",
      f_site: "Situs", f_all: "Semua", f_from: "Dari", f_to: "Sampai", f_show: "Tampilkan",
      flag_all: "Semua survei", flag_error: "Ada kesalahan", flag_warn: "Ada kesalahan atau peringatan", flag_clean: "Tanpa masalah",
      flag_unreviewed: "Belum direview", flag_needs_fix: "Perlu perbaikan", flag_approved: "Disetujui",
      search_ph: "Cari plot, inisial, catatan",
      signin_h: "MASUK UNTUK MEREVIEW DATA M-PROVE",
      signin_p: "Gunakan akun ArcGIS Anda. Anda hanya akan melihat dan mengubah data yang diizinkan untuk akun Anda.",
      signin_btn: "Masuk dengan ArcGIS",
      signin_no_app: "Salinan aplikasi ini belum memiliki OAuth client ID. Isi appId di config.js (lihat README).",
      signin_no_data: "Anda masuk sebagai {user}, tetapi data survei tidak dapat dibaca:\n{error}\n\nAkun Anda mungkin belum ditambahkan ke grup M-PROVE QC Reviewers. Hubungi Ricky Jones (Adventure Scientists).",
      sign_out: "Keluar",
      confirm_signout: "Ada perubahan yang belum disimpan. Tetap keluar?",
      th_date: "Tanggal", th_site: "Situs", th_plot: "Plot", th_by: "Oleh", th_pmus: "PMU", th_items: "Item",
      th_photos: "Foto", th_errors: "Kesalahan", th_warns: "Peringatan", th_review: "Review",
      export_btn: "Unduh daftar masalah (CSV)", refresh_btn: "Muat ulang data",
      pick: "Pilih survei di peta atau di tabel.",
      sum_of: "<b>{n}</b> dari {total} survei", sum_err: "<b>{n}</b> dengan kesalahan", sum_warn: "<b>{n}</b> hanya dengan peringatan",
      sum_clean: "<b>{n}</b> tanpa masalah", sum_reviewed: "<b>{n}</b> sudah direview", sum_no_qc: "Kolom review belum disiapkan",
      sum_unsaved: "<b>{n}</b> data belum disimpan",
      confirm_reload: "Memuat ulang akan membuang perubahan yang belum disimpan. Lanjutkan?",
      reloaded: "Data dimuat ulang",
      no_plot: "Tanpa plot", survey_no: "survei #{n}",
      save: "Simpan perubahan", saving: "Menyimpan…", discard: "Batalkan", changed_n: "{n} data diubah",
      checks_h: "Pemeriksaan otomatis", checks_tag: "{e} kesalahan · {w} peringatan", no_issues: "Tidak ada masalah",
      review_h: "Review", not_reviewed: "Belum direview", review_by: " oleh {user}", review_on: " pada {date}",
      review_notes: "Catatan review",
      status_approved: "Disetujui", status_needs_fix: "Perlu perbaikan",
      mark_approved: "Setujui dan simpan", mark_needs_fix: "Tandai perlu perbaikan dan simpan",
      clear_review: "Hapus review", confirm_clear: "Hapus status review untuk survei ini?",
      review_off: "Status review belum disimpan. Tambahkan pertanyaan tersembunyi bernama {fields} ke survei (lihat README), lalu panel ini dapat digunakan untuk menyetujui atau menandai survei.",
      survey_h: "Survei", location: "Lokasi", none: "tidak ada", submitted: "Dikirim", last_edited: "Terakhir diubah",
      by_who: "{when} oleh {who}", public_form: "formulir publik",
      pmus_h: "PMU", pmu_tag: "{items} data item · {photos} foto", item_n: "Item {n}",
      saved_n: "{n} data tersimpan",
      save_failed: "Gagal menyimpan: {error}. Akun Anda mungkin tidak memiliki izin mengubah data ini.",
      pmu_reference: "PMU Referensi", pmu_north: "PMU Utara", pmu_east: "PMU Timur", pmu_south: "PMU Selatan", pmu_west: "PMU Barat",
      pmu_short_reference: "Referensi", pmu_short_north: "Utara", pmu_short_east: "Timur", pmu_short_south: "Selatan", pmu_short_west: "Barat",
      photo_north_photo: "Foto arah utara", photo_east_photo: "Foto arah timur", photo_south_photo: "Foto arah selatan", photo_west_photo: "Foto arah barat",
      photo_sky_view_canopy_image: "Pandangan ke langit (kanopi)", photo_birdseye_view_ground_image: "Pandangan dari atas (tanah)",
      photo_additional_photos: "Foto tambahan", photo_image_other_waste: "Foto plastik lainnya",
      field_date_plot_last_cleaned: "Kapan terakhir kali plot ini dibersihkan?",
      i_site_missing: "Situs tidak diisi",
      i_plot_missing: "Plot tidak diisi",
      i_plot_site: "Plot {plot} bukan bagian dari situs {site}",
      i_date_missing: "Tanggal survei tidak diisi",
      i_date_future: "Tanggal survei berada di masa depan",
      i_date_early: "Tanggal survei sebelum {date}",
      i_cleaned_after: "Tanggal plot terakhir dibersihkan setelah tanggal survei",
      i_no_location: "Lokasi tidak tercatat",
      i_far: "Lokasi berjarak {km} km dari survei {site} lainnya",
      i_dup: "Plot dan hari yang sama dengan survei {list}",
      i_mon_missing: "{pmu}: tidak dijawab apakah dipantau",
      i_skip_reason: "{pmu} dilewati tanpa alasan",
      i_skip_items: "{pmu} ditandai tidak dipantau tetapi memiliki {n} data item",
      i_cov_missing: "{pmu}: persentase cakupan plastik tidak diisi",
      i_cov_range: "{pmu}: cakupan {cov}% di luar 0–100",
      i_cov_no_items: "{pmu}: cakupan {cov}% tetapi tidak ada item yang dicatat",
      i_items_no_cov: "{pmu}: {n} data item tetapi cakupan 0%",
      i_photos_missing: "{pmu}: foto tidak ada: {list}",
      i_item: "{pmu} item {n}",
      i_type_missing: "{item}: jenis plastik tidak diisi",
      i_other_desc: "{item}: \"lainnya\" tanpa keterangan",
      i_count_missing: "{item}: jumlah tidak diisi",
      i_count_low: "{item}: jumlah {c}",
      i_count_high: "{item}: jumlah {c} sangat tinggi",
      i_size_missing: "{item}: ukuran tidak diisi",
      i_how_missing: "{item}: \"cara ditemukan\" tidak diisi",
      i_full_skipped: "Ditandai rangkaian PMU lengkap tetapi {n} PMU dilewati",
    },
  };

  const KEY = "mprove-qc-lang";
  const saved = (() => { try { return localStorage.getItem(KEY); } catch (e) { return null; } })();
  let lang = saved in STR ? saved : /^id\b/i.test(navigator.language || "") ? "id" : "en";
  const listeners = [];

  const has = (key) => key in STR.en;
  function t(key, vars = {}) {
    const s = STR[lang][key] ?? STR.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
  }
  function applyStatic() {
    document.documentElement.lang = lang;
    document.title = t("title");
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
    document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  }
  function set(next) {
    if (!(next in STR) || next === lang) return;
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) { /* private mode: choice lasts this visit */ }
    applyStatic();
    listeners.forEach((fn) => fn(lang));
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (b) set(b.dataset.lang);
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", applyStatic);
  else applyStatic();

  return { t, has, set, get lang() { return lang; }, onChange: (fn) => listeners.push(fn) };
})();
