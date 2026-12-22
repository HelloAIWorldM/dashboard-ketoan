const { chromium } = require("playwright"),
  X = require("../public/xlsx.full.min.js"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const url =
  process.argv[2] ||
  require("node:url").pathToFileURL(
    require("node:path").resolve("public/index.html"),
  ).href;
const h = [
    "Mã hóa đơn",
    "Ngày",
    "Chi nhánh",
    "Nhóm hàng",
    "Thanh toán",
    "Số lượng",
    "Đơn giá",
    "Thuế",
  ],
  r = ["HD01", "2026-03-04", "A", "Bút", "Tiền mặt", 2, 100000, 10000],
  base = [h, r],
  set = (i, x) => [h, r.with(i, x)],
  swap = base.map((v) => [v[1], v[0], ...v.slice(2)]);
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 990 } });
    let failures = [],
      n = 0;
    p.setDefaultTimeout(4000);
    p.on("pageerror", (e) => {
      console.log(e);
      failures.push(e.message);
    });
    p.on("dialog", (d) => d.accept());
    await p.goto(url);
    await p.waitForSelector("#cards b");
    const get = (sel) => p.locator(sel).textContent();
    const choose = (id, v) => p.selectOption("#" + id, v);
    async function test(name, rows, options = {}) {
      n++;
      const {
        paste,
        format,
        change,
        bad,
        sum = "210.000,00",
        count = "1",
        day,
      } = options;
      if (paste) {
        await p.click("#paste");
        await p.fill("textarea", rows.map((v) => v.join("\t")).join("\n"));
        await p.click("#apply");
      } else if (typeof rows === "string") await p.setInputFiles("#file", rows);
      else {
        const w = X.utils.book_new(),
          s = X.utils.aoa_to_sheet(rows);
        if (format === "format") {
          s.B2.z = "dd/mm/yyyy";
          s.G2.z = '#,##0 "đ"';
        }
        if (format === "percent") s.H2.z = "0%";
        if (format === "second" || format === "named")
          X.utils.book_append_sheet(
            w,
            X.utils.aoa_to_sheet([["Báo cáo"]]),
            "Tổng hợp",
          );
        X.utils.book_append_sheet(
          w,
          s,
          format === "named" ? "HoaDon" : "Bán hàng",
        );
        await p.setInputFiles("#file", {
          name: "test.xlsx",
          mimeType: "application/octet-stream",
          buffer: Buffer.from(X.write(w, { type: "array", bookType: "xlsx" })),
        });
      }
      await p.waitForSelector("#wizard[open]");
      try {
        if (change) await change();
        if (bad) {
          assert(await p.isDisabled("#accept"));
          assert.match(await get("#problems"), bad);
          await p.click("#back");
          if (paste) await p.click("#close");
        } else {
          assert(!(await p.isDisabled("#accept")), await get("#problems"));
          await p.click("#accept");
          const cards = await p.locator("#cards b").allTextContents();
          assert.equal(cards[0], sum);
          assert.equal(cards[3], count);
          if (day)
            assert.equal(
              await get("main tbody tr:first-child td:nth-child(2)"),
              day,
            );
        }
        console.log("OK", n, name);
      } catch (e) {
        console.log("FAIL", name, e.message, await get("#problems"));
        failures.push(name);
        if (await p.isVisible("#wizard")) await p.click("#back");
        if (await p.isVisible("#sheet")) await p.click("#close");
      }
    }
    await test("Excel", base);
    await test("Excel serial", set(1, 46085), {
      format: "format",
      day: "2026-03-04",
    });
    await test("Đảo cột", swap);
    await test("Số HĐ", [h.with(0, "Số HĐ"), r]);
    await test("Tổng sai", [h.concat("Tổng tiền"), r.concat(999999)], {
      bad: /không khớp/,
    });
    await test("STT", [
      ["STT", ...h],
      [1, ...r],
    ]);
    await test(
      "Thiếu thuế",
      base.map((v) => v.slice(0, 7)),
      {
        change: async () => {
          assert(await p.isDisabled("#accept"));
          await p.check("#missing");
        },
        sum: "200.000,00",
      },
    );
    await test("Tiêu đề phụ", [["Báo cáo"], h, r]);
    await test("Trang 2", base, { format: "second" });
    await test("HoaDon", base, { format: "named" });
    await test("Excel 5%", set(7, 0.05), { format: "percent" });
    await test("Hai dòng", [h, r, r.with(3, "Vở")], {
      change: async () => {
        assert(await p.isDisabled("#accept"));
        await p.check("#multi");
      },
      sum: "420.000,00",
    });
    const vi = () => choose("number", "vi");
    for (const [name, rows, change, day] of [
      ["Dán", base],
      ["Đảo", swap],
      ["Ngày bán", [h.with(1, "Ngày bán"), r]],
      ["Ghi chú", [h.concat("Ghi chú"), r.concat("A")]],
      ["100.000", set(6, "100.000"), vi],
      ["100.000,00", set(6, "100.000,00")],
      ["100.000 ₫", set(6, "100.000 ₫"), vi],
      [
        "03/04",
        set(1, "03/04/2026"),
        () => choose("order", "mdy"),
        "2026-03-04",
      ],
      [
        "04/03",
        set(1, "04/03/2026"),
        () => choose("order", "dmy"),
        "2026-03-04",
      ],
      ["5%", set(7, "5%")],
    ])
      await test(name, rows, { paste: true, change, day });
    await test("Đòi xác nhận ngày", set(1, "03/04/2026"), { bad: /thứ tự/ });
    const ambiguous = r.with(1, "01/02/2026");
    const january = r.with(0, "HD02").with(1, "01/15/2026");
    const priorCards = await p.locator("#cards b").allTextContents();
    for (const paste of [true, false]) {
      await test("Ngày mơ hồ dù có dòng gợi ý kiểu Mỹ", [h, ambiguous, january], {
        paste,
        bad: /thứ tự/,
        change: async () => {
          assert.match(await get("#hints"), /Gợi ý.*tháng\/ngày\/năm/);
        },
      });
      assert.deepEqual(await p.locator("#cards b").allTextContents(), priorCards);
    }
    await test("Chọn rõ ngày/tháng, giữ hai tháng khác nhau", [
      h, ambiguous, january.with(1, "2026-01-15"),
    ], {
      paste: true,
      change: () => choose("order", "dmy"),
      day: "2026-02-01",
      sum: "420.000,00",
      count: "2",
    });
    assert.match(await get("#months"), /01\/2026.*02\/2026/s);
    await test("Chọn rõ tháng/ngày", [h, ambiguous, january], {
      change: () => choose("order", "mdy"),
      day: "2026-01-15",
      sum: "420.000,00",
      count: "2",
    });
    assert.equal(await p.locator("main tbody tr").filter({ hasText: "HD01" }).locator("td").nth(1).textContent(), "2026-01-02");

    await test("Đòi xác nhận số", set(6, "100.000"), {
      paste: true,
      bad: /phân cách/,
    });
    await test("Ngày lỗi", set(1, "31/02/2026"), { bad: /không tồn tại/ });
    await test("Mã mâu thuẫn", [h, r, r.with(2, "B")], {
      change: () => p.check("#multi"),
      bad: /khác ngày/,
    });
    await test("Tiếng Anh", [
      [
        "Invoice ID",
        "Date",
        "Store",
        "Product",
        "Payment",
        "Qty",
        "Unit price",
        "Tax",
      ],
      r,
    ]);
    await test("Chỉ tổng", [
      ["Mã đơn", "Ngày", "Doanh thu", "VAT"],
      ["A", "2026-01-01", 210000, "5%"],
    ]);
    await test("Tỷ lệ", set(7, "0,05"), {
      change: () => choose("vat", "ratio"),
    });
    await test("Thuế suất", [h.with(7, "Thuế suất"), r.with(7, 5)]);
    await test("Trước thuế", [h.concat("Thành tiền"), r.concat(200000)], {
      change: () => choose("basis", "before"),
    });
    await test("USD", set(6, "$100,000.00"), { paste: true });
    await test("Đổi sheet", base, {
      format: "second",
      change: async () => {
        await choose("tab", "Tổng hợp");
        assert(await p.isDisabled("#accept"));
        await choose("tab", "Bán hàng");
      },
    });
    const custom = [h.with(0, "RefNo"), r];
    await test("Ghép tay", custom, {
      change: async () => {
        await choose("map0", "0");
        await p.check("#remember");
      },
    });
    await p.reload();
    await test("Nhớ cấu hình", custom, {
      change: async () => assert(await p.isChecked("#remember")),
    });
    await test("Xóa cấu hình", custom, {
      change: () => p.click("#forget"),
      bad: /mã hóa đơn/,
    });
    const pasted = fs
      .readFileSync("public/HoaDon.csv", "utf8")
      .trim()
      .split(/\r?\n/)
      .map((s, i) => {
        const row = s.split(",");
        if (i) {
          const [y, m, d] = row[1].split("-");
          row[1] = Number(m) + "/" + Number(d) + "/" + y;
          for (const k of [6, 7]) row[k] = String(Number(row[k]));
        }
        return row;
      });
    await test("Dán A:H không có tổng, 596 ô thuế ba số lẻ", pasted, {
      paste: true,
      sum: "322.966,75",
      count: "1.000",
      change: async () => {
        assert(await p.isDisabled("#accept"));
        await choose("order", "mdy");
        console.log(
          "A:H",
          await get("#summary"),
          (await get("#problems")).split("\n")[0],
        );
        if (process.env.REGRESSION_IMAGE)
          await p.screenshot({ path: process.env.REGRESSION_IMAGE });
        assert.equal(await get("#problems"), "");
        assert.equal(await p.inputValue("#number"), "auto");
      },
    });
    await test(
      "Dán A:H dấu phẩy thập phân",
      pasted.map((row) => row.map((v) => v.replace(".", ","))),
      { paste: true, sum: "322.966,75", count: "1.000", change: () => choose("order", "mdy") },
    );
    await test("Chỉ có thuế ba số lẻ", set(7, "21.783"), {
      paste: true,
      bad: /phân cách/,
    });
    await test(
      "Dữ liệu mâu thuẫn trong cột thuế",
      [
        h,
        r.with(7, "21.783"),
        r.with(0, "X").with(7, "1,23"),
        r.with(0, "Y").with(7, "2.45"),
      ],
      { paste: true, bad: /phân cách/ },
    );
    if (process.env.TEST_SHEETS) {
      const [formatted, raw] = JSON.parse(
        fs.readFileSync(process.env.TEST_SHEETS, "utf8"),
      );
      const sum = raw
        .slice(1)
        .reduce((s, r) => s + r[9], 0)
        .toLocaleString("vi-VN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      for (const [name, rows] of [
        ["Sheets có định dạng", formatted],
        ["Sheets giá trị gốc", raw],
        ["Sheets đảo cột", formatted.map((v) => [...v].reverse())],
      ])
        await test(name, rows, {
          paste: true,
          sum,
          count: "10",
          change: async () => {
            if (name === "Sheets có định dạng" && process.env.TEST_IMAGE)
              await p.screenshot({ path: process.env.TEST_IMAGE });
          },
        });
    }
    for (const [label, file] of [
      ["CSV mẫu", "public/HoaDon.csv"],
      ["Excel mẫu", process.env.TEST_BOOK],
      ["CSV ngày Mỹ", process.env.TEST_CSV],
    ])
      if (file)
        await test(label, file, {
          sum: "322.966,75",
          count: "1.000",
          change: async () => {
            if (label === "CSV ngày Mỹ") await choose("order", "mdy");
            assert.equal(await p.inputValue("#number"), "auto");
          },
        });
    await p.setViewportSize({ width: 390, height: 844 });
    await test("Mobile", base, {
      paste: true,
      change: async () =>
        assert(
          await p.evaluate(
            () =>
              document.querySelector("#wizard").scrollWidth <=
              document.querySelector("#wizard").clientWidth,
          ),
        ),
    });
    await p.setViewportSize({ width: 1400, height: 940 });
    await test("Excel nhiều dòng", [h, r, r.with(3, "Vở")], {
      change: () => p.check("#multi"),
      sum: "420.000,00",
    });
    for (const id of ["save", "csv"]) {
      const download = p.waitForEvent("download");
      await p.click("#" + id);
      const result = await download;
      const file = require("node:path").join(
        require("node:os").tmpdir(),
        "aqua-" + Date.now() + "-" + result.suggestedFilename(),
      );
      await result.saveAs(file);
      await test("Nhập lại " + id, file, {
        change: () => p.check("#multi"),
        sum: "420.000,00",
      });
      fs.unlinkSync(file);
    }
    await test("Excel mã thiếu", [h, r.with(0, "")], { bad: /thiếu/ });
    await test(
      "Ngày tháng trái ngược",
      [h, r.with(1, "01/14/2026"), r.with(1, "14/01/2026")],
      { bad: /nhất quán/ },
    );
    await test("Thuế trống", [h, r.with(7, "")], { bad: /thiếu/ });
    await test("Tiền Việt nhiều nhóm", set(6, "1.000.000 ₫"), {
      sum: "2.010.000,00",
      paste: true,
    });
    await test("Mẫu lỗi không đổi bảng", set(6, "abc"), { bad: /kiểu số/ });
    assert.equal(await get("#cards article:first-child b"), "2.010.000,00");
    await test("Chọn tiêu đề thủ công", [["Báo cáo"], ["Tên"], h, r], {
      change: async () => {
        await p.fill("#line", "1");
        assert(await p.isDisabled("#accept"));
        await p.fill("#line", "3");
      },
    });
    await test(
      "Thuế suất số thập phân",
      [h.with(7, "VAT Rate"), r.with(7, "0.05")],
      {
        change: async () => {
          assert(await p.isDisabled("#accept"));
          await choose("vat", "ratio");
        },
      },
    );
    await test("Từ chối ghép trùng", base, {
      change: () => choose("map3", "2"),
      bad: /một lần/,
    });
    await test(
      "Tổng xác minh định dạng Việt",
      [h.concat("Tổng tiền"), r.with(6, "100.000").concat(210000)],
      { paste: true },
    );
    await test("Từ chối số lượng âm", set(5, -2), { bad: /không âm/ });
    await test("Bảng chuẩn thử lại", base);
    await p.click("#add");
    for (let [i, value] of r.with(0, "HD02").with(6, "100.000").entries())
      await p.locator("#fields input").nth(i).fill(String(value));
    await choose("entryNumber", "vi");
    await p.click("form .primary");
    assert.equal(await get("#cards article:first-child b"), "420.000,00");
    assert.equal(await get("#cards article:last-child b"), "2");
    console.log("OK", ++n, "Thêm hóa đơn thủ công");
    await p.click("#add");
    for (let [i, value] of r.entries())
      await p.locator("#fields input").nth(i).fill(String(value));
    await p.click("form .primary");
    assert.match(await get("#warn"), /Trùng mã/);
    await p.click("#cancel");
    console.log("OK", ++n, "Chặn mã thủ công bị lặp");
    await p.click("summary");
    await p.click("#demo");
    await choose("month", "2019-02");
    await choose("branch", "Giza");
    await choose("channel", "Tiền mặt");
    assert.equal(await get("#cards article:first-child b"), "10.798,20");
    assert.equal(await get("#cards article:last-child b"), "36");
    console.log("OK", ++n, "Lọc 36 hóa đơn");

    console.log(n, "tests, failures:", failures);
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
})();
