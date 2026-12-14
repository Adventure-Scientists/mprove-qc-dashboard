/* Charts tab: plastic monitoring summaries for the M-PROVE study design.
 * Plain HTML/SVG, no chart library. app.js calls QC_CHARTS.render(list, ctx) with the
 * filtered surveys whenever the charts tab is showing or the filters/language change.
 */
window.QC_CHARTS = (() => {
  // Brand marine family. Aqua and orange pass the colour-blind checks as a pair;
  // gray is the de-emphasis colour (lean plots, uncleaned controls), never a third hue.
  const COL = { rhiz: "#389abd", sonn: "#e14a00", lean: "#939393", grid: "#e3e7e6", ink: "#20211f", ink2: "#5b605e" };
  const RAMP = ["#e8f3f7", "#389abd", "#102e35"]; // sequential: light → dark

  let X; // context from app.js for the current render
  const t = (k, v) => X.t(k, v);
  const esc = (v) => X.esc(v);
  const num = (v, d = 0) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString(X.lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: d, minimumFractionDigits: d }));
  const pct = (v) => (v == null ? "—" : num(v, v < 10 ? 1 : 0));
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

  // ---------- plot and survey helpers ----------
  const parsePlot = (id) => {
    const m = /^([A-Z]+)_([A-Z]+)_Z(\d)/.exec(id || "");
    if (!m) return { site: null, kind: null, zone: null };
    return { site: m[1], zone: Number(m[3]), kind: m[2] === "LEAN" ? "lean" : m[2] === "SA" ? "sonn" : "rhiz" };
  };
  const expectedPmus = (id) => (parsePlot(id).kind === "lean" ? 4 : 5);
  const monitored = (s) => X.C.pmus.filter((p) => s.attr[`${p}_pmu_monitored`] === "yes");
  // Plot plastic cover for one survey: average of the PMUs monitored with a cover value.
  const surveyCover = (s) =>
    mean(monitored(s).map((p) => s.attr[`plastic_coverage_percent_${p}`]).filter((v) => typeof v === "number" && v >= 0 && v <= 100));
  const day = (s) => X.localDate(s.attr.date_time);
  const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  const numDay = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const kindName = (k) => t("sp_" + k);
  const niceMax = (v) => { for (const m of [10, 20, 25, 40, 50, 60, 80, 100]) if (v <= m) return m; return 100; };

  function rampColor(f) {
    f = Math.max(0, Math.min(1, f));
    const [a, b, u] = f < 0.5 ? [RAMP[0], RAMP[1], f * 2] : [RAMP[1], RAMP[2], (f - 0.5) * 2];
    const h = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
    const c = [0, 1, 2].map((i) => Math.round(h(a, i) + (h(b, i) - h(a, i)) * u));
    return { fill: `rgb(${c})`, text: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 140 ? COL.ink : "#fafbf9" };
  }
  const tableHtml = (head, rows) =>
    `<table class="data"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
      .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
      .join("")}</tbody></table>`;
  const legend = (items) =>
    `<div class="legend">${items.map(([c, label, shape]) => `<span><i class="${shape || "dot"}" style="background:${c}"></i>${esc(label)}</span>`).join("")}</div>`;

  // ---------- tiles ----------
  function tiles(list) {
    const plots = new Set(list.map((s) => s.attr.plot_id).filter(Boolean));
    const pmuObs = list.reduce((n, s) => n + monitored(s).length, 0);
    const items = list.reduce((n, s) => n + X.C.pmus.reduce((m, p) => m + s.items[p].reduce((k, it) => k + (Number(it.attr[`number_item_in_pmu_${p}`]) || 0), 0), 0), 0);
    const share = Math.min(100, (pmuObs / X.C.pmuTarget) * 100);
    return `
      <div class="tile"><div class="label">${esc(t("tile_surveys"))}</div><div class="value">${num(list.length)}</div></div>
      <div class="tile"><div class="label">${esc(t("tile_plots"))}</div><div class="value">${num(plots.size)}</div><div class="delta">${esc(t("tile_of", { n: X.C.studyPlots.length }))}</div></div>
      <div class="tile wide"><div class="label">${esc(t("tile_pmu"))}</div><div class="value">${num(pmuObs)}</div>
        <div class="meter" data-tip="${esc(t("tile_pmu_tip", { n: num(pmuObs), target: num(X.C.pmuTarget), p: num(share, 1) }))}"><span style="width:${share}%"></span></div>
        <div class="delta">${esc(t("tile_pmu_of", { n: num(X.C.pmuTarget) }))}</div></div>
      <div class="tile"><div class="label">${esc(t("tile_items"))}</div><div class="value">${num(items)}</div></div>`;
  }

  // ---------- 1. monitoring progress ----------
  function progress(list) {
    const C = X.C;
    if (C.monitoringStart) list = list.filter((s) => day(s) >= C.monitoringStart);
    const endDay = X.filters.to || X.localDate(Date.now());
    const days = list.map(day).filter(Boolean).sort();
    const from = [X.filters.from, C.monitoringStart].filter(Boolean).sort().pop();
    const startDay = from || days[0];
    if (!startDay) return { html: `<p class="empty">${esc(t("ch_empty"))}</p>`, table: null };
    const monday = (d) => { const n = dayNum(d); return n - ((new Date(n * 864e5).getUTCDay() + 6) % 7); };
    const w0 = monday(startDay), w1 = monday(endDay);
    const weeks = [];
    for (let w = w0; w <= w1; w += 7) weeks.push(w);

    const byPlot = new Map();
    for (const s of list) {
      const id = s.attr.plot_id, d = day(s);
      if (!id || !d) continue;
      if (!byPlot.has(id)) byPlot.set(id, []);
      byPlot.get(id).push({ d, w: monday(d), n: monitored(s).length });
    }
    const site = X.filters.site;
    const plots = [...C.studyPlots, ...[...byPlot.keys()].filter((id) => !C.studyPlots.includes(id)).sort()].filter(
      (id) => !site || parsePlot(id).site === site,
    );
    const endN = dayNum(endDay);
    const cols = `minmax(120px, 150px) repeat(${weeks.length}, 14px) 96px 64px`;
    let h = `<div class="pg-wrap"><div class="pg" style="grid-template-columns:${cols}">`;
    // month labels
    h += `<div></div>`;
    let lastMonth = "";
    for (const w of weeks) {
      const mid = w + 3; // label each week by its Thursday, so a week starting Nov 30 reads as December
      const m = numDay(mid).slice(0, 7);
      const label = m !== lastMonth ? new Date(mid * 864e5).toLocaleDateString(X.lang === "id" ? "id-ID" : "en-US", { month: "short", timeZone: "UTC" }) : "";
      lastMonth = m;
      h += `<div class="pg-month">${esc(label)}</div>`;
    }
    h += `<div class="pg-hd">${esc(t("pg_last"))}</div><div class="pg-hd num">${esc(t("pg_days"))}</div>`;

    const rows = [];
    let lastGroup = "";
    for (const id of plots) {
      const p = parsePlot(id);
      const group = `${p.site} · ${t("zone_n", { n: p.zone })}`;
      if (group !== lastGroup) { h += `<div class="pg-group" style="grid-column:1/-1">${esc(group)}</div>`; lastGroup = group; }
      const visits = byPlot.get(id) || [];
      const exp = expectedPmus(id);
      h += `<div class="pg-label">${esc(id)}</div>`;
      for (const w of weeks) {
        const v = visits.filter((x) => x.w === w);
        if (!v.length) { h += `<div class="cell"></div>`; continue; }
        const best = Math.max(...v.map((x) => x.n));
        const cls = best >= exp ? "full" : "part";
        const tip = t("pg_cell", { plot: id, date: numDay(w), n: v.length, pmus: best, exp });
        h += `<div class="cell ${cls}" data-tip="${esc(tip)}">${v.length > 1 ? v.length : ""}</div>`;
      }
      const last = visits.map((x) => x.d).sort().pop();
      const due = p.site === "MLP" && p.zone === 1 ? C.visitDays.MLP_Z1 : C.visitDays.other;
      const since = last ? endN - dayNum(last) : null;
      const late = since == null || since > due;
      h += `<div class="pg-last">${last ? esc(last) : esc(t("pg_none"))}</div>`;
      h += `<div class="pg-days num ${late ? "late" : ""}" ${late ? `data-tip="${esc(t("pg_late", { n: due }))}"` : ""}>${late ? "! " : ""}${since == null ? "—" : since}</div>`;
      rows.push([id, p.site, p.zone, kindName(p.kind), visits.length, visits.reduce((n, x) => n + x.n, 0), last || "", since ?? "", due]);
    }
    h += `</div></div>`;
    h += legend([[COL.rhiz, t("pg_full"), "sq"], ["#b9dcea", t("pg_part"), "sq"], ["#f1f3f2", t("pg_nov"), "sq"]]);
    h += `<p class="foot">${esc(t("pg_foot", { date: endDay, start: startDay }))}</p>`;
    return {
      html: h,
      table: [[t("tb_plot"), t("tb_site"), t("tb_zone"), t("tb_type"), t("tb_surveys"), t("tb_pmus"), t("tb_last"), t("tb_days"), t("tb_due")], rows],
    };
  }

  // ---------- 2. pollution gradient ----------
  function plotCovers(list) {
    const m = new Map();
    for (const s of list) {
      const id = s.attr.plot_id, v = surveyCover(s);
      if (!id || v == null) continue;
      if (!m.has(id)) m.set(id, []);
      m.get(id).push(v);
    }
    return [...m].map(([id, vs]) => ({ id, ...parsePlot(id), v: mean(vs), n: vs.length })).filter((p) => p.site);
  }
  function gradient(list) {
    const C = X.C;
    const sites = C.sites.filter((s) => !X.filters.site || s.code === X.filters.site);
    const pts = plotCovers(list).filter((p) => sites.some((s) => s.code === p.site));
    if (!pts.length) return { html: `<p class="empty">${esc(t("ch_empty"))}</p>`, table: null };
    const cells = {};
    for (const s of sites) for (const z of [1, 2, 3]) {
      const ps = pts.filter((p) => p.site === s.code && p.zone === z && p.kind !== "lean");
      cells[`${s.code}${z}`] = { v: mean(ps.map((p) => p.v)), n: ps.length };
    }
    const max = niceMax(Math.max(...pts.map((p) => p.v), ...Object.values(cells).map((c) => c.v || 0)));

    // heatmap
    let h = `<div class="gr"><div class="heat"><div class="heat-grid"><div></div>${[1, 2, 3].map((z) => `<div class="heat-hd">${esc(t("zone_n", { n: z }))}<small>${esc(t("zone_pos_" + z))}</small></div>`).join("")}`;
    for (const s of sites) {
      h += `<div class="heat-site"><b>${esc(s.name)}</b><small>${esc(t("level_" + s.level))}</small></div>`;
      for (const z of [1, 2, 3]) {
        const c = cells[`${s.code}${z}`];
        if (c.v == null) { h += `<div class="heat-cell nodata">${esc(t("gr_no_data"))}</div>`; continue; }
        const col = rampColor(c.v / max);
        h += `<div class="heat-cell" style="background:${col.fill};color:${col.text}" data-tip="${esc(t("gr_cell_tip", { site: s.name, z, v: pct(c.v), n: c.n }))}">${pct(c.v)}%<small>${esc(t("gr_n_plots", { n: c.n }))}</small></div>`;
      }
    }
    h += `</div><div class="ramp"><span>0%</span><i style="background:linear-gradient(90deg,${RAMP.join(",")})"></i><span>${max}%</span></div>
      <p class="foot">${esc(t("gr_cells_note"))}</p></div>`;

    // strip plot
    const W = 640, L = 132, R = 16, rowH = 30, top = 8;
    const rowsDef = [];
    for (const s of sites) for (const z of [1, 2, 3]) rowsDef.push({ site: s.code, z });
    const H = top + rowsDef.length * rowH + 30;
    const x = (v) => L + (v / max) * (W - L - R);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="strip" role="img" aria-label="${esc(t("gr_strip_aria"))}">`;
    const xStep = max <= 25 ? 5 : max <= 50 ? 10 : 20;
    for (let v = 0; v <= max; v += xStep) {
      svg += `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${top + rowsDef.length * rowH}" stroke="${COL.grid}"/>`;
      svg += `<text x="${x(v)}" y="${top + rowsDef.length * rowH + 16}" class="tick" text-anchor="middle">${num(v)}%</text>`;
    }
    rowsDef.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2;
      if (i && r.z === 1) svg += `<line x1="0" x2="${W}" y1="${top + i * rowH}" y2="${top + i * rowH}" stroke="#c9cfcd"/>`;
      svg += `<text x="0" y="${y + 4}" class="lab">${esc(r.site)} · ${esc(t("zone_n", { n: r.z }))}</text>`;
      const off = { rhiz: -6, sonn: 6, lean: 0 };
      for (const p of pts.filter((p) => p.site === r.site && p.zone === r.z))
        svg += `<circle cx="${x(p.v)}" cy="${y + off[p.kind]}" r="5" fill="${COL[p.kind]}" stroke="#fff" stroke-width="2" data-tip="${esc(t("gr_dot_tip", { plot: p.id, v: pct(p.v), n: p.n }))}"/>`;
    });
    svg += `<text x="${W - R}" y="${H - 1}" class="tick" text-anchor="end">${esc(t("gr_cover"))}</text></svg>`;
    h += `<div class="strip-wrap">${svg}${legend([[COL.rhiz, kindName("rhiz")], [COL.sonn, kindName("sonn")], [COL.lean, kindName("lean")]])}</div></div>`;

    const rows = pts.sort((a, b) => a.id.localeCompare(b.id)).map((p) => [p.id, p.site, p.zone, kindName(p.kind), p.n, pct(p.v)]);
    return { html: h, table: [[t("tb_plot"), t("tb_site"), t("tb_zone"), t("tb_type"), t("tb_surveys"), t("tb_cover")], rows] };
  }

  // ---------- 3. HyperClean ----------
  function hyperclean(list) {
    const HC = X.C.hyperclean;
    const groups = [
      { key: "rT", ids: HC.rhizTreatment, color: COL.rhiz },
      { key: "rC", ids: HC.rhizControl, color: COL.lean },
      { key: "sT", ids: HC.sonnTreatment, color: COL.sonn },
    ];
    const obs = [];
    for (const s of list) {
      const g = groups.find((g) => g.ids.includes(s.attr.plot_id));
      const v = surveyCover(s), d = day(s);
      if (g && v != null && d && (!HC.baseline || d >= HC.baseline)) obs.push({ g: g.key, id: s.attr.plot_id, d, n: dayNum(d), v });
    }
    if (!obs.length) return { html: `<p class="empty">${esc(t("hc_empty"))}</p>`, table: null };
    const startN = dayNum(HC.start);
    const lo = Math.min(...obs.map((o) => o.n), startN), hi = Math.max(...obs.map((o) => o.n), startN, lo + 1);
    const W = 680, H = 300, L = 44, R = 150, T = 24, B = 34;
    const max = niceMax(Math.max(...obs.map((o) => o.v)));
    const x = (n) => L + ((n - lo) / (hi - lo)) * (W - L - R);
    const y = (v) => T + (1 - v / max) * (H - T - B);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="line" role="img" aria-label="${esc(t("hc_aria"))}">`;
    for (let v = 0; v <= max; v += max / 4) {
      svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${COL.grid}"/><text x="${L - 6}" y="${y(v) + 4}" class="tick" text-anchor="end">${num(v)}%</text>`;
    }
    const span = hi - lo, step = span > 120 ? 30 : span > 40 ? 14 : span > 14 ? 7 : span > 6 ? 2 : 1;
    for (let n = lo; n <= hi; n += step)
      svg += `<text x="${x(n)}" y="${H - B + 18}" class="tick" text-anchor="${n === lo ? "start" : n + step > hi ? "end" : "middle"}">${esc(new Date(n * 864e5).toLocaleDateString(X.lang === "id" ? "id-ID" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" }))}</text>`;
    // reference line: first cleanup
    svg += `<line x1="${x(startN)}" x2="${x(startN)}" y1="${T - 8}" y2="${H - B}" stroke="${COL.ink2}" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    svg += `<text x="${x(startN) + 6}" y="${T - 10}" class="ref">${esc(t("hc_start", { date: HC.start }))}</text>`;
    // individual plot values, light
    for (const o of obs) {
      const g = groups.find((g) => g.key === o.g);
      svg += `<circle cx="${x(o.n)}" cy="${y(o.v)}" r="3" fill="${g.color}" opacity="0.35" data-tip="${esc(t("hc_plot_tip", { plot: o.id, date: o.d, v: pct(o.v) }))}"/>`;
    }
    const rows = [];
    const ends = [];
    for (const g of groups) {
      // Per day: average each plot's surveys first, so a plot surveyed twice counts once.
      const byDay = new Map();
      for (const o of obs.filter((o) => o.g === g.key)) {
        if (!byDay.has(o.n)) byDay.set(o.n, new Map());
        const plots = byDay.get(o.n);
        if (!plots.has(o.id)) plots.set(o.id, []);
        plots.get(o.id).push(o.v);
      }
      const pts = [...byDay].sort((a, b) => a[0] - b[0]).map(([n, plots]) => {
        const vs = [...plots.values()].map(mean);
        return { n, v: mean(vs), k: vs.length };
      });
      if (!pts.length) continue;
      svg += `<polyline fill="none" stroke="${g.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((p) => `${x(p.n)},${y(p.v)}`).join(" ")}"/>`;
      for (const p of pts) {
        svg += `<circle cx="${x(p.n)}" cy="${y(p.v)}" r="5" fill="${g.color}" stroke="#fff" stroke-width="2" data-tip="${esc(t("hc_tip", { group: t("hc_" + g.key), date: numDay(p.n), v: pct(p.v), n: p.k }))}"/>`;
        rows.push([t("hc_" + g.key), numDay(p.n), p.k, pct(p.v)]);
      }
      const last = pts[pts.length - 1];
      ends.push({ y: y(last.v), x: x(last.n), label: t("hc_" + g.key) });
    }
    // end labels with leader lines, spaced so they don't overlap
    ends.sort((a, b) => a.y - b.y);
    let prev = -Infinity;
    for (const e of ends) {
      const ly = Math.max(e.y, prev + 16);
      prev = ly;
      const lx = W - R + 14;
      svg += `<line x1="${e.x + 6}" y1="${e.y}" x2="${lx - 4}" y2="${ly - 4}" stroke="${COL.grid}"/><text x="${lx}" y="${ly}" class="lab">${esc(e.label)}</text>`;
    }
    svg += `</svg>`;
    const h = `${svg}${legend(groups.map((g) => [g.color, t("hc_" + g.key), "line"]))}<p class="foot">${esc(t("hc_foot", { date: HC.baseline }))}</p>`;
    return { html: h, table: [[t("tb_group"), t("tb_date"), t("tb_plots"), t("tb_cover")], rows] };
  }

  // ---------- 4. composition ----------
  function composition(list) {
    const recs = [];
    for (const s of list)
      for (const p of X.C.pmus)
        for (const it of s.items[p]) {
          const a = it.attr, pp = parsePlot(s.attr.plot_id);
          recs.push({
            site: s.attr.site || pp.site, kind: pp.kind,
            waste: a[`waste_items_${p}`], count: Number(a[`number_item_in_pmu_${p}`]) || 0,
            how: String(a[`how_items_found_${p}`] || "").split(",").filter(Boolean),
            size: String(a[`item_size_${p}`] || "").split(",").filter(Boolean),
          });
        }
    if (!recs.length) return { html: `<p class="empty">${esc(t("ch_empty"))}</p>`, table: null };
    const sites = X.C.sites.filter((s) => recs.some((r) => r.site === s.code));
    const kinds = ["rhiz", "sonn", "lean"].filter((k) => recs.some((r) => r.kind === k));
    const ch = X.choiceName;
    const tableRows = [];

    // shares[col][row] in %
    function panel(title, note, rowCodes, rowName, cols, colName, colTotal, valueFor, nLabel) {
      const shares = cols.map((c) => { const tot = colTotal(c); return rowCodes.map((r) => (tot ? (valueFor(c, r) / tot) * 100 : null)); });
      const max = Math.max(1, ...shares.flat().filter((v) => v != null));
      let h = `<div class="bt"><h3>${esc(title)}</h3><div class="bt-grid" style="grid-template-columns:minmax(150px,1.3fr) repeat(${cols.length}, minmax(110px,1fr))"><div></div>`;
      h += cols.map((c) => `<div class="bt-hd">${esc(colName(c))}<small>${esc(nLabel(colTotal(c)))}</small></div>`).join("");
      rowCodes.forEach((r, i) => {
        h += `<div class="bt-row">${esc(rowName(r))}</div>`;
        cols.forEach((c, j) => {
          const v = shares[j][i];
          tableRows.push([title, rowName(r), colName(c), pct(v)]);
          h += `<div class="bt-cell" data-tip="${esc(t("cp_tip", { row: rowName(r), col: colName(c), v: pct(v) }))}"><span class="bar" style="width:${v ? Math.max(2, (v / max) * 78) : 0}%"></span><span class="val">${v ? pct(v) + "%" : "—"}</span></div>`;
        });
      });
      return h + `</div>${note ? `<p class="foot">${esc(note)}</p>` : ""}</div>`;
    }

    // a) plastic type by site, share of items counted
    const wasteCodes = Object.keys((X.FL.choices.waste_items_reference) || {});
    const allWaste = [...new Set([...wasteCodes, ...recs.map((r) => r.waste).filter(Boolean)])];
    const wasteTot = (code) => recs.filter((r) => r.waste === code).reduce((n, r) => n + r.count, 0);
    const wasteRows = allWaste.filter((c) => wasteTot(c) > 0).sort((a, b) => wasteTot(b) - wasteTot(a));
    let h = panel(
      t("cp_types"), "", wasteRows, (c) => ch("waste_items_reference", c, c), sites, (s) => s.name,
      (s) => recs.filter((r) => r.site === s.code).reduce((n, r) => n + r.count, 0),
      (s, c) => recs.filter((r) => r.site === s.code && r.waste === c).reduce((n, r) => n + r.count, 0),
      (n) => t("cp_n_items", { n: num(n) }),
    );
    // b) how found by tree type, share of item records
    const how = X.C.multiSelect.how_items_found;
    h += panel(
      t("cp_how"), t("cp_how_note"), how, (c) => ch("how_items_found_reference", c, c), kinds, kindName,
      (k) => recs.filter((r) => r.kind === k).length,
      (k, c) => recs.filter((r) => r.kind === k && r.how.includes(c)).length,
      (n) => t("cp_n_recs", { n: num(n) }),
    );
    // c) size by site, share of item records
    const sizes = X.C.multiSelect.item_size;
    h += panel(
      t("cp_size"), t("cp_how_note"), sizes, (c) => ch("item_size_reference", c, c), sites, (s) => s.name,
      (s) => recs.filter((r) => r.site === s.code).length,
      (s, c) => recs.filter((r) => r.site === s.code && r.size.includes(c)).length,
      (n) => t("cp_n_recs", { n: num(n) }),
    );
    return { html: `<div class="comp">${h}</div>`, table: [[t("tb_chart"), t("tb_cat"), t("tb_col"), t("tb_share")], tableRows] };
  }

  // ---------- render ----------
  const BUILDERS = { progress, gradient, hyperclean, composition };
  function render(list, ctx) {
    X = ctx;
    document.getElementById("ch-tiles").innerHTML = tiles(list);
    for (const card of document.querySelectorAll("#charts .card[data-chart]")) {
      let out;
      try {
        out = BUILDERS[card.dataset.chart](list);
      } catch (e) {
        console.error(e);
        out = { html: `<p class="empty">${esc(t("ch_error", { error: e.message }))}</p>`, table: null };
      }
      card.querySelector(".chart-body").innerHTML = out.html;
      const tb = card.querySelector(".chart-table"), btn = card.querySelector(".tbl-btn");
      tb.innerHTML = out.table ? tableHtml(out.table[0], out.table[1]) : "";
      btn.hidden = !out.table;
      btn.textContent = t(tb.hidden ? "ch_table" : "ch_table_hide");
    }
  }

  // Table toggles and the shared hover tooltip.
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#charts .tbl-btn");
    if (!b) return;
    const tb = b.closest(".card").querySelector(".chart-table");
    tb.hidden = !tb.hidden;
    b.textContent = X ? t(tb.hidden ? "ch_table" : "ch_table_hide") : "";
  });
  const tip = () => document.getElementById("tip");
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest && e.target.closest("#charts [data-tip]");
    if (!el) { tip().hidden = true; return; }
    tip().textContent = el.dataset.tip;
    tip().hidden = false;
  });
  document.addEventListener("scroll", () => (tip().hidden = true), true);
  document.addEventListener("mousemove", (e) => {
    const el = tip();
    if (el.hidden) return;
    const w = el.offsetWidth;
    el.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + "px";
    el.style.top = e.clientY + 16 + "px";
  });

  return { render };
})();
