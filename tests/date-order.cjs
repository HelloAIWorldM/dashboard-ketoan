const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const XLSX = require("../public/xlsx.full.min.js");

const root = path.resolve(__dirname, "..");
const h = ["Mã hóa đơn", "Ngày", "Chi nhánh", "Nhóm hàng", "Thanh toán", "Số lượng", "Đơn giá", "Thuế"];
const row = (id, date) => [id, date, "A", "Bút", "Tiền mặt", 2, 100, 10];
const a = row("HD01", "01/02/2026");
const b = row("HD02", "01/15/2026");
const ctx = vm.createContext({ XLSX, head: h });
const ledger = vm.runInContext(fs.readFileSync(path.join(root, "public/importer.js"), "utf8") + "\nLedger;", ctx);
const parse = (rows, order = "auto", epoch = false) => ledger.convert(rows, {
  start: 1, map: ledger.suggest(rows[0]), order, epoch, number: "auto", vat: "auto", before: false, multi: false, missing: false,
});
const asRows = (w) => XLSX.utils.sheet_to_json(w.Sheets[w.SheetNames[0]], {
  header: 1, defval: "", blankrows: true, raw: true,
});
const csv = (rows) => asRows(XLSX.read(rows.map(r => r.join(",")).join("\n"), {type:"string", raw:true}));
const paste = (rows) => asRows(XLSX.read(rows.map(r => r.join("\t")).join("\n"), {type:"string", raw:true, FS:"\t"}));
const excel = (rows) => {
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(rows), "HoaDon");
  return asRows(XLSX.read(XLSX.write(w, {type:"buffer", bookType:"xlsx"}), {type:"buffer", raw:true, cellNF:true}));
};
const days = result => Array.from(result.out, r => r[1]);
const ok = result => assert.equal(result.errors.length, 0, result.errors.join("\n"));
const blocked = result => assert.match(result.errors.join("\n"), /chưa rõ thứ tự/);
for (const [label, input] of Object.entries({csv, paste, excel})) {
  test(label + ": ambiguous date rejected alone and with unambiguous date", () => {
    blocked(parse(input([h,a])));
    const pair = parse(input([h,a,b]));
    blocked(pair);
    assert.equal(pair.order,"mdy"); // hint only
    assert.deepEqual(days(pair), ["2026-01-15"]);
    blocked(parse(input([h,b,a])));
  });
  test(label + ": DMY or MDY must be explicitly selected", () => {
    const vi = parse(input([h,a,row("HD02","2026-01-15")]), "dmy");
    ok(vi); assert.deepEqual(days(vi), ["2026-02-01", "2026-01-15"]);
    assert.equal(vi.sum,4200000);
    const us = parse(input([h,a,b]), "mdy");
    ok(us); assert.deepEqual(days(us), ["2026-01-02","2026-01-15"]);
    assert.equal(us.sum,4200000);
    assert.match(parse(input([h,a,b]), "dmy").errors.join("\n"), /ngày không tồn tại/);
  });
}
test("ISO, unambiguous DMY/MDY, same day-month, leap day", () => {
  for (const [value, expected] of [
    ["2026-02-01","2026-02-01"], ["15/01/2026","2026-01-15"],
    ["01/15/2026","2026-01-15"], ["02/02/2026","2026-02-02"],
    ["2024-02-29","2024-02-29"],
  ]) {const result = parse([h,row("HD01",value)]);ok(result);assert.deepEqual(days(result),[expected]);}
});
test("mixed date order, impossible and non-leap dates rejected", () => {
  assert.throws(() => parse([h,b,row("HD03","14/01/2026")]),/không nhất quán/);
  for (const value of ["2026-02-29","31/02/2026","2026-13-01"])
    assert.match(parse([h,row("HD01",value)]).errors.join("\n"),/ngày không tồn tại/);
});
test("Excel serial date in 1900 and 1904 systems", () => {
  const date = 46085;
  for (const [value,epoch] of [[date,false],[date-1462,true]]) {
    const result = parse(excel([h,row("HD01",value)]),"auto",epoch);
    ok(result);assert.deepEqual(days(result),["2026-03-04"]);
  }
});
test("1000 sample invoices retain exact total", () => {
  const rows = asRows(XLSX.read(fs.readFileSync(path.join(root,"public/HoaDon.csv"),"utf8"),{type:"string",raw:true}));
  const result = parse(rows);
  ok(result);assert.equal(result.count,1000);assert.equal(result.sum,3229667490);
  const mdy = rows.map((r,i) => i ? r.with(1,r[1].replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$2/$3/$1")) : r);
  blocked(parse(mdy));
  const explicit = parse(mdy,"mdy");
  ok(explicit);assert.equal(explicit.sum,result.sum);assert.deepEqual(days(explicit),days(result));
});
