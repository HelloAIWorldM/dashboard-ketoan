const $ = (x) => document.querySelector(x),
  [head, ...sample] = sampleRows,
  fmt = (v, d = 2) =>
    v.toLocaleString("vi-VN", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }),
  escapeText = (v) =>
    String(v)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;"),
  sum = (a, f) => a.reduce((n, x) => n + f(x), 0),
  net = (r) => Math.round(r[5] * r[6] * 10000),
  tax = (r) => Math.round(r[7] * 10000),
  total = (r) => net(r) + tax(r),
  money = (n) => fmt(n / 10000),
  month = (r) => r[1].slice(0, 7),
  label = (k) => k.slice(5) + "/" + k.slice(0, 4);
let data = [],
  shown = [],
  page = 0,
  source = "",
  dirty = false;
const filters = [
  ["#month", month, "Tất cả tháng"],
  ["#branch", (r) => r[2], "Mọi chi nhánh"],
  ["#channel", (r) => r[4], "Mọi kênh"],
];
function load(rows, name) {
  data = rows;
  source = name;
  $("#error").textContent = "";
  $("#search").value = "";
  for (let [id, f, title] of filters)
    $(id).replaceChildren(
      new Option(title, ""),
      ...[...new Set(rows.map(f))]
        .sort()
        .map((v) => new Option(id === "#month" ? label(v) : v, v)),
    );
  render();
}
const invoices = (rows) => new Set(rows.map((r) => r[0].toUpperCase())).size;
function render() {
  page = 0;
  const a = data.filter((r) =>
      filters.every(([id, f]) => !$(id).value || $(id).value === f(r)),
    ),
    s = sum(a, total),
    n = invoices(a);
  $("#info").textContent =
    source +
    "  ·  " +
    fmt(n, 0) +
    " / " +
    fmt(invoices(data), 0) +
    " hóa đơn  ·  Đơn vị tiền gốc" +
    (dirty ? "  ·  Chưa xuất tệp" : "");
  $("#cards").innerHTML = [
    ["Tổng thanh toán", money(s)],
    ["Tiền trước thuế", money(sum(a, net))],
    ["Tiền thuế", money(sum(a, tax))],
    ["Số hóa đơn", fmt(n, 0)],
  ]
    .map(
      ([k, v]) => "<article><small>" + k + "</small><b>" + v + "</b></article>",
    )
    .join("");
  let seq = [...new Set(a.map(month))].sort(),
    last = seq.at(-1),
    prior = seq.at(-2),
    recent = sum(
      a.filter((r) => month(r) === last),
      total,
    ),
    before = sum(
      a.filter((r) => month(r) === prior),
      total,
    );
  $("#delta").textContent = before
    ? label(last) +
      " so với " +
      label(prior) +
      "  •  " +
      (recent >= before ? "Tăng " : "Giảm ") +
      fmt(Math.abs((100 * (recent - before)) / before), 1) +
      "%"
    : "Cần hai kỳ có số liệu để so sánh.";
  let cash = sum(
    a.filter((r) => r[4].toLowerCase() === "tiền mặt"),
    total,
  );
  $("#bank").textContent = a.some((r) => r[4] === "Chưa rõ")
    ? "Chưa đủ thông tin phân loại tiền mặt"
    : "Ngoài kênh “Tiền mặt”  •  " +
      money(s - cash) +
      "  " +
      (s ? "(" + fmt((100 * (s - cash)) / s, 1) + "%)" : "");
  function groups(f) {
    let m = new Map();
    for (let r of a) {
      let k = f(r);
      m.set(k, (m.get(k) || 0) + total(r));
    }
    return [...m].sort((x, y) => y[1] - x[1]);
  }
  let m = groups(month),
    p = groups((r) => r[4]),
    b = groups((r) => r[2]),
    g = groups((r) => r[3]);
  function bars(id, arr, max) {
    $(id).innerHTML =
      arr
        .map(
          ([k, v]) =>
            '<div><span style="overflow-wrap:anywhere">' +
            escapeText(id === "#months" ? label(k) : k) +
            '</span><div class=track><i style="width:' +
            (100 * v) / (max || 1) +
            '%"></i></div><b>' +
            money(v) +
            "</b></div>",
        )
        .join("") || "Không có dữ liệu";
  }
  bars(
    "#months",
    [...m].sort((a, b) => a[0].localeCompare(b[0])),
    m[0]?.[1],
  );
  bars("#pay", p, p[0]?.[1]);
  const lead = (title, z) =>
    title +
    " <b>" +
    escapeText(z[0][0]) +
    "</b> đạt " +
    money(z[0][1]) +
    " (" +
    (s ? fmt((100 * z[0][1]) / s, 1) + "%" : "chưa có tỷ trọng") +
    ").";
  $("#notes").innerHTML = n
    ? [
        "Bình quân mỗi hóa đơn <b>" + money(s / n) + "</b>.",
        lead("Chi nhánh dẫn đầu", b),
        lead("Nhóm cao nhất", g),
        lead("Kênh lớn nhất", p),
        "Tháng " +
          label(m[0][0]) +
          " có tổng cao nhất, đạt <b>" +
          money(m[0][1]) +
          "</b>.",
        "Đã bán <b>" +
          fmt(
            sum(a, (r) => r[5]),
            0,
          ) +
          "</b> sản phẩm, bình quân " +
          fmt(sum(a, (r) => r[5]) / n) +
          " mỗi hóa đơn.",
      ]
        .map((t) => "<div>" + t + "</div>")
        .join("")
    : "Hãy xóa bộ lọc để xem toàn bộ hóa đơn.";
  shown = a
    .filter((r) =>
      r[0].toLowerCase().includes($("#search").value.toLowerCase()),
    )
    .sort((x, y) => y[1].localeCompare(x[1]));
  table();
}
$("thead").innerHTML =
  "<tr>" +
  [...head.slice(0, 5), "Thuế", "Tổng tiền"]
    .map((v) => "<th>" + v + "</th>")
    .join("") +
  "</tr>";
function table() {
  let start = page * 12;
  $("tbody").innerHTML = shown
    .slice(start, start + 12)
    .map(
      (r) =>
        "<tr>" +
        [...r.slice(0, 5), money(tax(r)), money(total(r))]
          .map((x) => "<td>" + escapeText(x) + "</td>")
          .join("") +
        "</tr>",
    )
    .join("");
  $("#count").textContent = shown.length
    ? start +
      1 +
      "–" +
      Math.min(start + 12, shown.length) +
      " / " +
      shown.length +
      " dòng"
    : "Không tìm thấy hóa đơn";
  $("#prev").disabled = !page;
  $("#next").disabled = start + 12 >= shown.length;
  $("#csv").disabled = !shown.length;
}
$("#prev").onclick = () => {
  page--;
  table();
};
$("#next").onclick = () => {
  page++;
  table();
};
filters.forEach(([id]) => ($(id).onchange = render));
$("#search").oninput = render;
$("#reset").onclick = () => load(data, source);
function replaceOK() {
  return !dirty || confirm("Thay dữ liệu chưa xuất tệp?");
}
$("#demo").onclick = () => {
  if (replaceOK()) {
    dirty = false;
    load(sample, "Dữ liệu mẫu");
  }
};
$("#importer").onclick = () => $("#file").click();
function save(csv) {
  let w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    w,
    XLSX.utils.aoa_to_sheet([
      head,
      ...(csv
        ? shown.map((r) => [
            ...r.slice(0, 5),
            ...r.slice(5).map((n) => n.toFixed(4)),
          ])
        : data),
    ]),
    "HoaDon",
  );
  XLSX.writeFile(w, csv ? "DaLoc.csv" : "HoaDon.xlsx");
  if (!csv) {
    dirty = false;
    render();
  }
}
$("#save").onclick = () => save(false);
$("#csv").onclick = () => save(true);
$("#fields").innerHTML = head
  .map(
    (v, i) =>
      "<label>" +
      v +
      "<input required " +
      (i === 1 ? "type=date" : "") +
      "></label>",
  )
  .join("");
$("#add").onclick = () => {
  $("#warn").textContent = "";
  $("dialog").showModal();
};
$("#cancel").onclick = () => $("dialog").close();
$("form").onsubmit = (e) => {
  e.preventDefault();
  try {
    let row = [...$("#fields").querySelectorAll("input")].map((z) => z.value);
    let result = Ledger.convert([head, row], {
      start: 1,
      map: [0, 1, 2, 3, 4, 5, 6, 7, -1],
      vat: "money",
      number: $("#entryNumber").value,
    });
    if (result.errors.length) throw Error(result.errors[0]);
    let a = result.out[0];
    if (data.some((r) => r[0].toUpperCase() === a[0].toUpperCase()))
      throw Error("Trùng mã " + a[0]);
    dirty = true;
    load([...data, a], source);
    $("dialog").close();
    e.target.reset();
  } catch (err) {
    $("#warn").textContent = err.message.replace(/^Dòng [0-9]+: /, "");
  }
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
};
$("#paste").onclick = () => {
  $("#issue").textContent = "";
  $("#sheet").showModal();
};
$("#close").onclick = () => $("#sheet").close();
load(sample, "Dữ liệu mẫu");
document.querySelector("#help").onclick = () => {
  document.querySelector("#guide").open = true;
};
