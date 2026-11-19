// ── Shared state ─────────────────────────────────────────────
const state = {
  mode: "date-range",
  division: "all",
  report: "revenue-customer",
};

// ── Mode Toggle ──────────────────────────────────────────────
const modeButtons = document.querySelectorAll(".mode-btn");
const panelDateRange = document.getElementById("panel-date-range");
const panelPeriodComparison = document.getElementById("panel-period-comparison");

modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    modeButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.mode = btn.dataset.mode;

    if (state.mode === "date-range") {
      panelDateRange.classList.remove("hidden");
      panelPeriodComparison.classList.add("hidden");
    } else {
      panelPeriodComparison.classList.remove("hidden");
      panelDateRange.classList.add("hidden");
    }
  });
});

// ── Division Toggle ──────────────────────────────────────────
const divButtons = document.querySelectorAll(".div-btn");
const reportsAll = document.getElementById("reports-all");
const reportsRolloff = document.getElementById("reports-rolloff");

divButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    divButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.division = btn.dataset.division;

    if (state.division === "all") {
      reportsAll.classList.remove("hidden");
      reportsRolloff.classList.add("hidden");
      state.report = reportsAll.querySelector(".report-btn.active")?.dataset.report ?? "revenue-customer";
    } else {
      reportsRolloff.classList.remove("hidden");
      reportsAll.classList.add("hidden");
      state.report = reportsRolloff.querySelector(".report-btn.active")?.dataset.report ?? "loads-customer";
    }
  });
});

// ── Report Tabs ───────────────────────────────────────────────
document.querySelectorAll(".report-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    btn.closest(".report-tabs").querySelectorAll(".report-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.report = btn.dataset.report;
  });
});

// ── Apply ─────────────────────────────────────────────────────
document.getElementById("apply-btn").addEventListener("click", () => {
  let datePayload;

  if (state.mode === "date-range") {
    const start = document.getElementById("dr-start").value;
    const end = document.getElementById("dr-end").value;
    if (!start || !end) {
      alert("Please select a start and end date.");
      return;
    }
    datePayload = { start, end };
  } else {
    const p1Start = document.getElementById("p1-start").value;
    const p1End = document.getElementById("p1-end").value;
    const p2Start = document.getElementById("p2-start").value;
    const p2End = document.getElementById("p2-end").value;
    if (!p1Start || !p1End || !p2Start || !p2End) {
      alert("Please select dates for both periods.");
      return;
    }
    datePayload = {
      period1: { start: p1Start, end: p1End },
      period2: { start: p2Start, end: p2End },
    };
  }

  const payload = JSON.stringify({ ...state, ...datePayload });
  FileMaker.PerformScript("LoadAdminDashboard", payload);
});

// ── Date helpers ────────────────────────────────────────────
// Returns fractional months between two date strings (YYYY-MM-DD).
function monthsBetween(startStr, endStr) {
  const days = (new Date(endStr) - new Date(startStr)) / 86400000;
  return days > 0 ? days / 30.4375 : 1;
}

// ── Report header (title + date range) ───────────────────────
function fmtInputDate(val) {
  if (!val) return "—";
  const [y, m, d] = val.split("-");
  return `${m}/${d}/${y}`;
}

function reportHeader(title, mode) {
  if (mode === "period-comparison") {
    const p1s = fmtInputDate(document.getElementById("p1-start")?.value);
    const p1e = fmtInputDate(document.getElementById("p1-end")?.value);
    const p2s = fmtInputDate(document.getElementById("p2-start")?.value);
    const p2e = fmtInputDate(document.getElementById("p2-end")?.value);
    return `<div class="report-header"><h2 class="report-title">${title}</h2><p class="report-date-range">P1: ${p1s} – ${p1e} &nbsp;|&nbsp; P2: ${p2s} – ${p2e}</p></div>`;
  }
  const start = fmtInputDate(document.getElementById("dr-start")?.value);
  const end   = fmtInputDate(document.getElementById("dr-end")?.value);
  return `<div class="report-header"><h2 class="report-title">${title}</h2><p class="report-date-range">${start} – ${end}</p></div>`;
}

// ── Sorting helpers ──────────────────────────────────────────
function parseSortVal(text) {
  // Detect MM/DD/YYYY date strings and sort by timestamp
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) {
    const d = new Date(text);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  const num = parseFloat(text.replace(/[$%+,]/g, ""));
  return isNaN(num) ? null : num;
}

function makeSortable(table) {
  const ths = table.querySelectorAll("thead th");
  const tbody = table.querySelector("tbody");

  ths.forEach((th, colIdx) => {
    th.classList.add("sortable");
    th.addEventListener("click", () => {
      const asc = th.dataset.sortDir !== "asc";
      ths.forEach((h) => { delete h.dataset.sortDir; h.classList.remove("sort-asc", "sort-desc"); });
      th.dataset.sortDir = asc ? "asc" : "desc";
      th.classList.add(asc ? "sort-asc" : "sort-desc");

      const rows = Array.from(tbody.rows);
      rows.sort((a, b) => {
        const aText = a.cells[colIdx]?.textContent.trim() ?? "";
        const bText = b.cells[colIdx]?.textContent.trim() ?? "";
        const aNum = parseSortVal(aText);
        const bNum = parseSortVal(bText);
        let cmp;
        if (aNum !== null && bNum !== null) {
          cmp = aNum - bNum;
        } else if (aNum !== null) {
          cmp = -1;
        } else if (bNum !== null) {
          cmp = 1;
        } else {
          cmp = aText.localeCompare(bText);
        }
        return asc ? cmp : -cmp;
      });
      rows.forEach((r) => tbody.appendChild(r));
    });
  });
}

// ── Division-grouping helper ─────────────────────────────────
// Returns [{divName, items}] sorted alphabetically by division.
function groupByDivision(items, getDivision) {
  const map = new Map();
  items.forEach((item) => {
    const d = getDivision(item);
    if (!map.has(d)) map.set(d, []);
    map.get(d).push(item);
  });
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([divName, items]) => ({ divName, items }));
}

// ── Date-Range: Revenue by Customer Report ────────────────────
// FM calls: window.showDateRangeRevenueCustomer(jsonData)
// jsonData — JSON string or array of { customer, revenue } objects
window.showDateRangeRevenueCustomer = function (jsonData) {
  const records = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  // Sum revenue by customerId; keep the customer name from the first occurrence
  const map = new Map();       // customerId → { name, total }
  for (const row of records) {
    const id = String(row.customerId ?? "").trim();
    const name = String(row.customer ?? "").trim();
    if (map.has(id)) {
      map.get(id).total += Number(row.revenue) || 0;
    } else {
      map.set(id, { name, total: Number(row.revenue) || 0 });
    }
  }

  const grandTotal = Array.from(map.values()).reduce((sum, v) => sum + v.total, 0);

  // Sort descending by total revenue
  const sorted = Array.from(map.values()).sort((a, b) => b.total - a.total);

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rows = sorted
    .map(({ name, total }) => {
      const pct = grandTotal > 0 ? ((total / grandTotal) * 100).toFixed(1) : "0.0";
      return `<tr>
          <td>${name}</td>
          <td class="num">$${fmt(total)}</td>
          <td class="num">${pct}%</td>
        </tr>`;
    })
    .join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Revenue by Customer", "date-range")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th class="num">Total Revenue</th>
            <th class="num">% of Total Revenue</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td>Total</td>
            <td class="num">$${fmt(grandTotal)}</td>
            <td class="num">100.0%</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Period-Comparison: Revenue by Customer Report ─────────────
// FM calls: window.showPeriodComparisonRevenueCustomer(jsonData)
// jsonData — JSON string or object of { period1: [...], period2: [...] }
//            each record: { customerId, customer, revenue }
window.showPeriodComparisonRevenueCustomer = function (jsonData) {
  const data = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  // Helper: sum an array of records into a Map of customerId → { name, total }
  function sumByCustomerId(records) {
    const map = new Map();
    for (const row of records) {
      const id = String(row.customerId ?? "").trim();
      const name = String(row.customer ?? "").trim();
      if (map.has(id)) {
        map.get(id).total += Number(row.revenue) || 0;
      } else {
        map.set(id, { name, total: Number(row.revenue) || 0 });
      }
    }
    return map;
  }

  const p1Map = sumByCustomerId(data.period1 ?? []);
  const p2Map = sumByCustomerId(data.period2 ?? []);

  // Union of all customer IDs across both periods
  const allIds = new Set([...p1Map.keys(), ...p2Map.keys()]);

  const grandTotal1 = Array.from(p1Map.values()).reduce((s, v) => s + v.total, 0);
  const grandTotal2 = Array.from(p2Map.values()).reduce((s, v) => s + v.total, 0);

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Build per-customer rows, sort descending by Period 1 revenue
  const customers = Array.from(allIds).map((id) => {
    const p1 = p1Map.get(id);
    const p2 = p2Map.get(id);
    return {
      name: (p1 ?? p2).name,
      total1: p1?.total ?? 0,
      total2: p2?.total ?? 0,
    };
  });
  customers.sort((a, b) => b.total1 - a.total1);

  const rows = customers
    .map(({ name, total1, total2 }) => {
      let changeCellContent;
      if (total1 === 0 && total2 === 0) {
        changeCellContent = "—";
      } else if (total1 === 0) {
        changeCellContent = '<span class="change-new">New</span>';
      } else {
        const pctChange = ((total2 - total1) / Math.abs(total1)) * 100;
        const sign = pctChange >= 0 ? "+" : "";
        const cls = pctChange === 0 ? "change-zero" : pctChange > 0 ? "change-pos" : "change-neg";
        changeCellContent = `<span class="${cls}">${sign}${pctChange.toFixed(1)}%</span>`;
      }
      return `<tr>
          <td>${name}</td>
          <td class="num">$${fmt(total1)}</td>
          <td class="num">$${fmt(total2)}</td>
          <td class="num">${changeCellContent}</td>
        </tr>`;
    })
    .join("");

  const grandChange = (() => {
    if (grandTotal1 === 0 && grandTotal2 === 0) return "—";
    if (grandTotal1 === 0) return '<span class="change-new">New</span>';
    const pct = ((grandTotal2 - grandTotal1) / Math.abs(grandTotal1)) * 100;
    const sign = pct >= 0 ? "+" : "";
    const cls = pct === 0 ? "change-zero" : pct > 0 ? "change-pos" : "change-neg";
    return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
  })();

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Revenue by Customer", "period-comparison")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th class="num">Period 1 Revenue</th>
            <th class="num">Period 2 Revenue</th>
            <th class="num">% Change</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td>Total</td>
            <td class="num">$${fmt(grandTotal1)}</td>
            <td class="num">$${fmt(grandTotal2)}</td>
            <td class="num">${grandChange}</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Shared helper: sum records into a Map keyed by route ──────
// Map value: { route, division, total }
function sumByRoute(records) {
  const map = new Map();
  for (const row of records) {
    const route = row.route ?? 0;
    const division = String(row.division ?? "").trim();
    const key = `${route}||${division}`;
    if (map.has(key)) {
      map.get(key).total += Number(row.revenue) || 0;
    } else {
      map.set(key, { route, division, total: Number(row.revenue) || 0 });
    }
  }
  return map;
}

// ── Date-Range: Revenue by Route Report ──────────────────────
// FM calls: window.showDateRangeRevenueRoute(jsonData)
// jsonData — JSON string or flat array of { route, division, revenue } records
window.showDateRangeRevenueRoute = function (jsonData) {
  const records = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
  const map = sumByRoute(records);

  const grandTotal = Array.from(map.values()).reduce((s, v) => s + v.total, 0);
  const sorted = Array.from(map.values()).sort((a, b) =>
    a.division.localeCompare(b.division) || b.total - a.total
  );

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rows = groupByDivision(sorted, (v) => v.division).flatMap(({ divName, items }) => [
    `<tr class="div-group-header"><td colspan="4">${divName}</td></tr>`,
    ...items.map(({ route, division, total }) => {
      const pct = grandTotal > 0 ? ((total / grandTotal) * 100).toFixed(1) : "0.0";
      return `<tr>
          <td>${route}</td>
          <td>${division}</td>
          <td class="num">$${fmt(total)}</td>
          <td class="num">${pct}%</td>
        </tr>`;
    }),
  ]).join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Revenue by Route", "date-range")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Route</th>
            <th>Division</th>
            <th class="num">Total Revenue</th>
            <th class="num">% of Total Revenue</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="2">Total</td>
            <td class="num">$${fmt(grandTotal)}</td>
            <td class="num">100.0%</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Period-Comparison: Revenue by Route Report ────────────────
// FM calls: window.showPeriodComparisonRevenueRoute(jsonData)
// jsonData — JSON string or object { period1: [...], period2: [...] }
window.showPeriodComparisonRevenueRoute = function (jsonData) {
  const data = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  const p1Map = sumByRoute(data.period1 ?? []);
  const p2Map = sumByRoute(data.period2 ?? []);

  const allKeys = new Set([...p1Map.keys(), ...p2Map.keys()]);

  const grandTotal1 = Array.from(p1Map.values()).reduce((s, v) => s + v.total, 0);
  const grandTotal2 = Array.from(p2Map.values()).reduce((s, v) => s + v.total, 0);

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const pctChangeCell = (t1, t2) => {
    if (t1 === 0 && t2 === 0) return "—";
    if (t1 === 0) return '<span class="change-new">New</span>';
    const pct = ((t2 - t1) / Math.abs(t1)) * 100;
    const sign = pct >= 0 ? "+" : "";
    const cls = pct === 0 ? "change-zero" : pct > 0 ? "change-pos" : "change-neg";
    return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
  };

  const routes = Array.from(allKeys).map((key) => {
    const p1 = p1Map.get(key);
    const p2 = p2Map.get(key);
    const ref = p1 ?? p2;
    return { route: ref.route, division: ref.division, total1: p1?.total ?? 0, total2: p2?.total ?? 0 };
  });
  routes.sort((a, b) => a.division.localeCompare(b.division) || b.total1 - a.total1);

  const rows = groupByDivision(routes, (v) => v.division).flatMap(({ divName, items }) => [
    `<tr class="div-group-header"><td colspan="5">${divName}</td></tr>`,
    ...items.map(({ route, division, total1, total2 }) =>
      `<tr>
          <td>${route}</td>
          <td>${division}</td>
          <td class="num">$${fmt(total1)}</td>
          <td class="num">$${fmt(total2)}</td>
          <td class="num">${pctChangeCell(total1, total2)}</td>
        </tr>`
    ),
  ]).join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Revenue by Route", "period-comparison")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Route</th>
            <th>Division</th>
            <th class="num">Period 1 Revenue</th>
            <th class="num">Period 2 Revenue</th>
            <th class="num">% Change</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="2">Total</td>
            <td class="num">$${fmt(grandTotal1)}</td>
            <td class="num">$${fmt(grandTotal2)}</td>
            <td class="num">${pctChangeCell(grandTotal1, grandTotal2)}</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Shared helper: sum records into a Map keyed by driver ─────
// Map value: { driver, division, total }
function sumByDriver(records) {
  const map = new Map();
  for (const row of records) {
    const driver = String(row.driver ?? "").trim();
    const division = String(row.division ?? "").trim();
    const key = `${driver}||${division}`;
    if (map.has(key)) {
      map.get(key).total += Number(row.revenue) || 0;
    } else {
      map.set(key, { driver, division, total: Number(row.revenue) || 0 });
    }
  }
  return map;
}

// ── Date-Range: Revenue by Driver Report ─────────────────────
// FM calls: window.showDateRangeRevenueDriver(jsonData)
// jsonData — JSON string or flat array of { driver, division, revenue } records
window.showDateRangeRevenueDriver = function (jsonData) {
  const records = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
  const map = sumByDriver(records);

  const grandTotal = Array.from(map.values()).reduce((s, v) => s + v.total, 0);
  const sorted = Array.from(map.values()).sort((a, b) =>
    a.division.localeCompare(b.division) || b.total - a.total
  );

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rows = groupByDivision(sorted, (v) => v.division).flatMap(({ divName, items }) => [
    `<tr class="div-group-header"><td colspan="4">${divName}</td></tr>`,
    ...items.map(({ driver, division, total }) => {
      const pct = grandTotal > 0 ? ((total / grandTotal) * 100).toFixed(1) : "0.0";
      return `<tr>
          <td>${driver}</td>
          <td>${division}</td>
          <td class="num">$${fmt(total)}</td>
          <td class="num">${pct}%</td>
        </tr>`;
    }),
  ]).join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Revenue by Driver", "date-range")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Driver</th>
            <th>Division</th>
            <th class="num">Total Revenue</th>
            <th class="num">% of Total Revenue</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="2">Total</td>
            <td class="num">$${fmt(grandTotal)}</td>
            <td class="num">100.0%</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Period-Comparison: Revenue by Driver Report ───────────────
// FM calls: window.showPeriodComparisonRevenueDriver(jsonData)
// jsonData — JSON string or object { period1: [...], period2: [...] }
window.showPeriodComparisonRevenueDriver = function (jsonData) {
  const data = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  const p1Map = sumByDriver(data.period1 ?? []);
  const p2Map = sumByDriver(data.period2 ?? []);

  const allKeys = new Set([...p1Map.keys(), ...p2Map.keys()]);

  const grandTotal1 = Array.from(p1Map.values()).reduce((s, v) => s + v.total, 0);
  const grandTotal2 = Array.from(p2Map.values()).reduce((s, v) => s + v.total, 0);

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const pctChangeCell = (t1, t2) => {
    if (t1 === 0 && t2 === 0) return "—";
    if (t1 === 0) return '<span class="change-new">New</span>';
    const pct = ((t2 - t1) / Math.abs(t1)) * 100;
    const sign = pct >= 0 ? "+" : "";
    const cls = pct === 0 ? "change-zero" : pct > 0 ? "change-pos" : "change-neg";
    return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
  };

  const drivers = Array.from(allKeys).map((key) => {
    const p1 = p1Map.get(key);
    const p2 = p2Map.get(key);
    const ref = p1 ?? p2;
    return { driver: ref.driver, division: ref.division, total1: p1?.total ?? 0, total2: p2?.total ?? 0 };
  });
  drivers.sort((a, b) => a.division.localeCompare(b.division) || b.total1 - a.total1);

  const rows = groupByDivision(drivers, (v) => v.division).flatMap(({ divName, items }) => [
    `<tr class="div-group-header"><td colspan="5">${divName}</td></tr>`,
    ...items.map(({ driver, division, total1, total2 }) =>
      `<tr>
          <td>${driver}</td>
          <td>${division}</td>
          <td class="num">$${fmt(total1)}</td>
          <td class="num">$${fmt(total2)}</td>
          <td class="num">${pctChangeCell(total1, total2)}</td>
        </tr>`
    ),
  ]).join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Revenue by Driver", "period-comparison")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Driver</th>
            <th>Division</th>
            <th class="num">Period 1 Revenue</th>
            <th class="num">Period 2 Revenue</th>
            <th class="num">% Change</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="2">Total</td>
            <td class="num">$${fmt(grandTotal1)}</td>
            <td class="num">$${fmt(grandTotal2)}</td>
            <td class="num">${pctChangeCell(grandTotal1, grandTotal2)}</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Shared helper: group records for avg-revenue-load ─────────
// Returns a Map of key → { labelCols: [], total, count }
function groupForAvgLoad(records, scope) {
  const map = new Map();
  for (const row of records) {
    if (row.load !== true) continue;
    let key, labelCols;
    if (scope === "customer") {
      key = String(row.customerId ?? "").trim();
      labelCols = [String(row.customer ?? "").trim()];
    } else if (scope === "route") {
      const route = row.route ?? 0;
      const div = String(row.division ?? "").trim();
      key = `${route}||${div}`;
      labelCols = [String(route), div];
    } else {
      key = String(row.division ?? "").trim();
      labelCols = [key];
    }
    if (map.has(key)) {
      const e = map.get(key);
      e.total += Number(row.revenue) || 0;
      e.count++;
    } else {
      map.set(key, { labelCols, total: Number(row.revenue) || 0, count: 1 });
    }
  }
  return map;
}

// ── Date-Range: Avg Revenue per Load Report ───────────────────
// FM calls: window.showDateRangeAvgRevenueLoad(jsonData)
// jsonData — JSON string or flat array; each record = 1 load
window.showDateRangeAvgRevenueLoad = function (jsonData) {
  const records = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  const scopeHeaders = {
    customer: ["Customer Name"],
    route:    ["Route", "Division"],
    division: ["Division"],
  };

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function renderTable(scope) {
    const map = groupForAvgLoad(records, scope);
    const sorted = Array.from(map.values()).sort((a, b) =>
      (b.total / b.count) - (a.total / a.count)
    );
    const grandTotal = sorted.reduce((s, v) => s + v.total, 0);
    const grandCount = sorted.reduce((s, v) => s + v.count, 0);
    const labelCols = scopeHeaders[scope];
    const colspan = labelCols.length;

    const theadCells = labelCols.map((h) => `<th>${h}</th>`).join("") +
      `<th class="num">Loads</th><th class="num">Total Revenue</th><th class="num">Avg Rev / Load</th>`;

    const rowHtml = ({ labelCols: lc, total, count }) =>
      `<tr>
          ${lc.map((v) => `<td>${v}</td>`).join("")}
          <td class="num">${count}</td>
          <td class="num">$${fmt(total)}</td>
          <td class="num">$${fmt(count > 0 ? total / count : 0)}</td>
        </tr>`;

    const totalCols = colspan + 3;
    const rows = scope === "route"
      ? groupByDivision(
          [...sorted].sort((a, b) => a.labelCols[1].localeCompare(b.labelCols[1]) || (b.total / b.count) - (a.total / a.count)),
          (v) => v.labelCols[1]
        ).flatMap(({ divName, items }) => [
          `<tr class="div-group-header"><td colspan="${totalCols}">${divName}</td></tr>`,
          ...items.map(rowHtml),
        ]).join("")
      : sorted.map(rowHtml).join("");

    const tfootLabel = colspan > 1 ? `<td colspan="${colspan}">Total</td>` : `<td>Total</td>`;
    const tfoot = `${tfootLabel}<td class="num">${grandCount}</td><td class="num">$${fmt(grandTotal)}</td><td class="num">$${fmt(grandCount > 0 ? grandTotal / grandCount : 0)}</td>`;

    const table = document.querySelector(".avg-report-table");
    table.querySelector("thead tr").innerHTML = theadCells;
    table.querySelector("tbody").innerHTML = rows;
    table.querySelector("tfoot tr").innerHTML = tfoot;
    makeSortable(table);
  }

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Average Revenue per Load", "date-range")}
      <div class="scope-selector">
        <span class="scope-label">Group by</span>
        <button class="scope-btn active" data-scope="customer">Customer</button>
        <button class="scope-btn" data-scope="route">Route</button>
        <button class="scope-btn" data-scope="division">Division</button>
      </div>
      <table class="report-table avg-report-table">
        <thead><tr></tr></thead>
        <tbody></tbody>
        <tfoot><tr></tr></tfoot>
      </table>
    </section>`;

  document.querySelectorAll(".scope-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".scope-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderTable(btn.dataset.scope);
    });
  });

  renderTable("customer");
};

// ── Period-Comparison: Avg Revenue per Load Report ────────────
// FM calls: window.showPeriodComparisonAvgRevenueLoad(jsonData)
// jsonData — JSON string or object { period1: [...], period2: [...] }
window.showPeriodComparisonAvgRevenueLoad = function (jsonData) {
  const data = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  const scopeHeaders = {
    customer: ["Customer Name"],
    route:    ["Route", "Division"],
    division: ["Division"],
  };

  const fmt = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const pctChangeCell = (a1, a2) => {
    if (a1 === 0 && a2 === 0) return "—";
    if (a1 === 0) return '<span class="change-new">New</span>';
    const pct = ((a2 - a1) / Math.abs(a1)) * 100;
    const sign = pct >= 0 ? "+" : "";
    const cls = pct === 0 ? "change-zero" : pct > 0 ? "change-pos" : "change-neg";
    return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
  };

  function renderTable(scope) {
    const p1Map = groupForAvgLoad(data.period1 ?? [], scope);
    const p2Map = groupForAvgLoad(data.period2 ?? [], scope);
    const allKeys = new Set([...p1Map.keys(), ...p2Map.keys()]);
    const labelCols = scopeHeaders[scope];
    const colspan = labelCols.length;

    const entries = Array.from(allKeys).map((key) => {
      const p1 = p1Map.get(key);
      const p2 = p2Map.get(key);
      const ref = p1 ?? p2;
      const avg1 = p1 ? p1.total / p1.count : 0;
      const avg2 = p2 ? p2.total / p2.count : 0;
      return { labelCols: ref.labelCols, avg1, avg2 };
    });
    entries.sort((a, b) => b.avg1 - a.avg1);

    const grandP1 = [...p1Map.values()];
    const grandP2 = [...p2Map.values()];
    const grandAvg1 = grandP1.length
      ? grandP1.reduce((s, v) => s + v.total, 0) / grandP1.reduce((s, v) => s + v.count, 0)
      : 0;
    const grandAvg2 = grandP2.length
      ? grandP2.reduce((s, v) => s + v.total, 0) / grandP2.reduce((s, v) => s + v.count, 0)
      : 0;

    const theadCells = labelCols.map((h) => `<th>${h}</th>`).join("") +
      `<th class="num">P1 Avg Rev / Load</th><th class="num">P2 Avg Rev / Load</th><th class="num">% Change</th>`;

    const rowHtml = ({ labelCols: lc, avg1, avg2 }) =>
      `<tr>
          ${lc.map((v) => `<td>${v}</td>`).join("")}
          <td class="num">$${fmt(avg1)}</td>
          <td class="num">$${fmt(avg2)}</td>
          <td class="num">${pctChangeCell(avg1, avg2)}</td>
        </tr>`;

    const totalCols = colspan + 3;
    const rows = scope === "route"
      ? groupByDivision(
          [...entries].sort((a, b) => a.labelCols[1].localeCompare(b.labelCols[1]) || b.avg1 - a.avg1),
          (v) => v.labelCols[1]
        ).flatMap(({ divName, items }) => [
          `<tr class="div-group-header"><td colspan="${totalCols}">${divName}</td></tr>`,
          ...items.map(rowHtml),
        ]).join("")
      : entries.map(rowHtml).join("");

    const tfootLabel = colspan > 1 ? `<td colspan="${colspan}">Total</td>` : `<td>Total</td>`;
    const tfoot = `${tfootLabel}<td class="num">$${fmt(grandAvg1)}</td><td class="num">$${fmt(grandAvg2)}</td><td class="num">${pctChangeCell(grandAvg1, grandAvg2)}</td>`;

    const table = document.querySelector(".avg-report-table");
    table.querySelector("thead tr").innerHTML = theadCells;
    table.querySelector("tbody").innerHTML = rows;
    table.querySelector("tfoot tr").innerHTML = tfoot;
    makeSortable(table);
  }

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Average Revenue per Load", "period-comparison")}
      <div class="scope-selector">
        <span class="scope-label">Group by</span>
        <button class="scope-btn active" data-scope="customer">Customer</button>
        <button class="scope-btn" data-scope="route">Route</button>
        <button class="scope-btn" data-scope="division">Division</button>
      </div>
      <table class="report-table avg-report-table">
        <thead><tr></tr></thead>
        <tbody></tbody>
        <tfoot><tr></tr></tfoot>
      </table>
    </section>`;

  document.querySelectorAll(".scope-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".scope-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderTable(btn.dataset.scope);
    });
  });

  renderTable("customer");
};

// ── Date-Range: Loads by Customer (Roll-Off) ──────────────────
// FM calls: window.showDateRangeLoadsCustomer(jsonData)
// jsonData — JSON string or object: { months: N, records: [...] }
//            each record = 1 load: { customerId, customer }
window.showDateRangeLoadsCustomer = function (jsonData) {
  const input = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
  const records = Array.isArray(input) ? input : (input.records ?? []);
  const drStart = document.getElementById("dr-start")?.value;
  const drEnd   = document.getElementById("dr-end")?.value;
  const months  = (drStart && drEnd) ? monthsBetween(drStart, drEnd)
                : (Array.isArray(input) ? 1 : (Number(input.months) || 1));

  const map = new Map(); // customerId → { name, count }
  for (const row of records) {
    if (row.load !== true) continue;
    const id = String(row.customerId ?? "").trim();
    const name = String(row.customer ?? "").trim();
    if (map.has(id)) {
      map.get(id).count++;
    } else {
      map.set(id, { name, count: 1 });
    }
  }

  const sorted = Array.from(map.values()).sort((a, b) => b.count - a.count);
  const grandCount = sorted.reduce((s, v) => s + v.count, 0);

  const fmtAvg = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rows = sorted
    .map(({ name, count }) =>
      `<tr>
          <td>${name}</td>
          <td class="num">${count}</td>
          <td class="num">${fmtAvg(count / months)}</td>
        </tr>`
    )
    .join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Loads by Customer", "date-range")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th class="num">Total Loads</th>
            <th class="num">Avg Loads / Month</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td>Total</td>
            <td class="num">${grandCount}</td>
            <td class="num">${fmtAvg(grandCount / months)}</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Period-Comparison: Loads by Customer (Roll-Off) ───────────
// FM calls: window.showPeriodComparisonLoadsCustomer(jsonData)
// jsonData — JSON string or object:
//   { period1: { months: N1, records: [...] },
//     period2: { months: N2, records: [...] } }
window.showPeriodComparisonLoadsCustomer = function (jsonData) {
  const data = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;

  function groupLoads(records) {
    const map = new Map();
    for (const row of records) {
      if (row.load !== true) continue;
      const id = String(row.customerId ?? "").trim();
      const name = String(row.customer ?? "").trim();
      if (map.has(id)) {
        map.get(id).count++;
      } else {
        map.set(id, { name, count: 1 });
      }
    }
    return map;
  }

  const p1Records = data.period1?.records ?? data.period1 ?? [];
  const p2Records = data.period2?.records ?? data.period2 ?? [];
  const p1Start = document.getElementById("p1-start")?.value;
  const p1End   = document.getElementById("p1-end")?.value;
  const p2Start = document.getElementById("p2-start")?.value;
  const p2End   = document.getElementById("p2-end")?.value;
  const months1 = (p1Start && p1End) ? monthsBetween(p1Start, p1End) : (Number(data.period1?.months) || 1);
  const months2 = (p2Start && p2End) ? monthsBetween(p2Start, p2End) : (Number(data.period2?.months) || 1);

  const p1Map = groupLoads(p1Records);
  const p2Map = groupLoads(p2Records);
  const allIds = new Set([...p1Map.keys(), ...p2Map.keys()]);

  const grandCount1 = [...p1Map.values()].reduce((s, v) => s + v.count, 0);
  const grandCount2 = [...p2Map.values()].reduce((s, v) => s + v.count, 0);

  const fmtAvg = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const pctChangeCell = (a1, a2) => {
    if (a1 === 0 && a2 === 0) return "—";
    if (a1 === 0) return '<span class="change-new">New</span>';
    const pct = ((a2 - a1) / Math.abs(a1)) * 100;
    const sign = pct >= 0 ? "+" : "";
    const cls = pct === 0 ? "change-zero" : pct > 0 ? "change-pos" : "change-neg";
    return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
  };

  const customers = Array.from(allIds).map((id) => {
    const p1 = p1Map.get(id);
    const p2 = p2Map.get(id);
    const name = (p1 ?? p2).name;
    const count1 = p1?.count ?? 0;
    const count2 = p2?.count ?? 0;
    return { name, count1, count2, avg1: count1 / months1, avg2: count2 / months2 };
  });
  customers.sort((a, b) => b.count1 - a.count1);

  const rows = customers
    .map(({ name, count1, count2, avg1, avg2 }) =>
      `<tr>
          <td>${name}</td>
          <td class="num">${count1}</td>
          <td class="num">${fmtAvg(avg1)}</td>
          <td class="num">${count2}</td>
          <td class="num">${fmtAvg(avg2)}</td>
          <td class="num">${pctChangeCell(avg1, avg2)}</td>
        </tr>`
    )
    .join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Loads by Customer", "period-comparison")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th class="num">P1 Total Loads</th>
            <th class="num">P1 Avg / Month</th>
            <th class="num">P2 Total Loads</th>
            <th class="num">P2 Avg / Month</th>
            <th class="num">% Change</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td>Total</td>
            <td class="num">${grandCount1}</td>
            <td class="num">${fmtAvg(grandCount1 / months1)}</td>
            <td class="num">${grandCount2}</td>
            <td class="num">${fmtAvg(grandCount2 / months2)}</td>
            <td class="num">${pctChangeCell(grandCount1 / months1, grandCount2 / months2)}</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Load-Frequency helpers ─────────────────────────────────
// Customers whose avg days between pulls exceeds this are flagged.
const INFREQUENT_THRESHOLD_DAYS = 45;

function parseServiceDate(str) {
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function avgDaysBetweenPulls(sortedDates) {
  if (sortedDates.length < 2) return null;
  let total = 0;
  for (let i = 1; i < sortedDates.length; i++) {
    total += (sortedDates[i] - sortedDates[i - 1]) / 86400000;
  }
  return total / (sortedDates.length - 1);
}

function groupLoadFrequency(records) {
  const map = new Map(); // customerId → { name, count, dateMsSet }
  for (const row of records) {
    if (row.load !== true) continue;
    const id   = String(row.customerId ?? "").trim();
    const name = String(row.customer   ?? "").trim();
    const d    = parseServiceDate(row.dateService ?? row.date);
    if (!map.has(id)) map.set(id, { name, count: 0, dateMsSet: new Set() });
    const e = map.get(id);
    e.count++;
    if (d) e.dateMsSet.add(d.getTime());
  }
  // Compute per-customer stats
  const result = new Map();
  for (const [id, { name, count, dateMsSet }] of map) {
    const sorted  = [...dateMsSet].sort((a, b) => a - b).map(ms => new Date(ms));
    const avgDays = avgDaysBetweenPulls(sorted);
    const lastDate = sorted.length ? sorted[sorted.length - 1] : null;
    result.set(id, { name, count, avgDays, lastDate });
  }
  return result;
}

function fmtDate(d) {
  if (!d) return "—";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}/${dd}/${d.getFullYear()}`;
}

// ── Date-Range: Load Frequency by Customer (Roll-Off) ───────────
// FM calls: window.showDateRangeLoadFrequency(jsonData)
// jsonData — JSON string or flat array of { customerId, customer, dateService } records
window.showDateRangeLoadFrequency = function (jsonData) {
  const records = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
  const map     = groupLoadFrequency(records);
  const sorted  = Array.from(map.values()).sort((a, b) => b.count - a.count);

  const rows = sorted.map(({ name, count, avgDays, lastDate }) => {
    const infrequent = avgDays !== null && avgDays > INFREQUENT_THRESHOLD_DAYS;
    const avgCell    = avgDays !== null
      ? `${avgDays.toFixed(1)}${infrequent ? ' <span class="freq-flag" title="Avg pull interval exceeds 45 days">⚠️</span>' : ""}`
      : "—";
    return `<tr${infrequent ? ' class="infrequent-row"' : ""}>
        <td>${name}</td>
        <td class="num">${count}</td>
        <td class="num">${avgCell}</td>
        <td>${fmtDate(lastDate)}</td>
      </tr>`;
  }).join("");

  const flagCount = sorted.filter(v => v.avgDays !== null && v.avgDays > INFREQUENT_THRESHOLD_DAYS).length;
  const legend    = flagCount > 0
    ? `<p class="freq-legend">⚠️ ${flagCount} customer${flagCount > 1 ? "s" : ""} averaging more than ${INFREQUENT_THRESHOLD_DAYS} days between pulls.</p>`
    : "";

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Load Frequency by Customer", "date-range")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th class="num">Total Loads</th>
            <th class="num">Avg Days Between Pulls</th>
            <th>Last Pull Date</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td>Total</td>
            <td class="num">${sorted.reduce((s, v) => s + v.count, 0)}</td>
            <td class="num">—</td>
            <td>—</td>
          </tr>
        </tfoot>
      </table>
      ${legend}
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};

// ── Period-Comparison: Load Frequency by Customer (Roll-Off) ──
// FM calls: window.showPeriodComparisonLoadFrequency(jsonData)
// jsonData — JSON string or object { period1: [...], period2: [...] }
window.showPeriodComparisonLoadFrequency = function (jsonData) {
  const data   = typeof jsonData === "string" ? JSON.parse(jsonData) : jsonData;
  const p1Map  = groupLoadFrequency(data.period1 ?? []);
  const p2Map  = groupLoadFrequency(data.period2 ?? []);
  const allIds = new Set([...p1Map.keys(), ...p2Map.keys()]);

  const pctChangeCell = (a1, a2) => {
    if (a1 === null && a2 === null) return "—";
    if (a1 === null || a1 === 0)   return '<span class="change-new">New</span>';
    if (a2 === null)               return "—";
    const pct  = ((a2 - a1) / Math.abs(a1)) * 100;
    const sign = pct >= 0 ? "+" : "";
    const cls  = pct === 0 ? "change-zero" : pct > 0 ? "change-pos" : "change-neg";
    return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
  };

  const customers = Array.from(allIds).map((id) => {
    const p1 = p1Map.get(id);
    const p2 = p2Map.get(id);
    return {
      name:      (p1 ?? p2).name,
      count1:    p1?.count    ?? 0,
      count2:    p2?.count    ?? 0,
      avgDays1:  p1?.avgDays  ?? null,
      avgDays2:  p2?.avgDays  ?? null,
      lastDate1: p1?.lastDate ?? null,
      lastDate2: p2?.lastDate ?? null,
    };
  });
  customers.sort((a, b) => b.count1 - a.count1);

  const fmtDays = (d) => d !== null ? d.toFixed(1) : "—";

  const rows = customers.map(({ name, count1, count2, avgDays1, avgDays2, lastDate1, lastDate2 }) => {
    const infrequent = (avgDays1 !== null && avgDays1 > INFREQUENT_THRESHOLD_DAYS)
                    || (avgDays2 !== null && avgDays2 > INFREQUENT_THRESHOLD_DAYS);
    return `<tr${infrequent ? ' class="infrequent-row"' : ""}>
        <td>${name}${infrequent ? ' <span class="freq-flag">⚠️</span>' : ""}</td>
        <td class="num">${count1}</td>
        <td class="num">${fmtDays(avgDays1)}</td>
        <td>${fmtDate(lastDate1)}</td>
        <td class="num">${count2}</td>
        <td class="num">${fmtDays(avgDays2)}</td>
        <td>${fmtDate(lastDate2)}</td>
        <td class="num">${pctChangeCell(avgDays1, avgDays2)}</td>
      </tr>`;
  }).join("");

  document.querySelector(".dashboard-body").innerHTML = `
    <section class="report-section">
      ${reportHeader("Load Frequency by Customer", "period-comparison")}
      <table class="report-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th class="num">P1 Loads</th>
            <th class="num">P1 Avg Days</th>
            <th>P1 Last Pull</th>
            <th class="num">P2 Loads</th>
            <th class="num">P2 Avg Days</th>
            <th>P2 Last Pull</th>
            <th class="num">% Change</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr class="total-row">
            <td>Total</td>
            <td class="num">${customers.reduce((s, v) => s + v.count1, 0)}</td>
            <td class="num">—</td>
            <td>—</td>
            <td class="num">${customers.reduce((s, v) => s + v.count2, 0)}</td>
            <td class="num">—</td>
            <td>—</td>
            <td class="num">—</td>
          </tr>
        </tfoot>
      </table>
    </section>`;
  makeSortable(document.querySelector(".report-table"));
};