// Each row represents a sale line. All monetary comparisons use 1/10000 units.
const Ledger = (() => {
  const keys = [
    "mã hóa đơn|số hđ|mã hđ|số hóa đơn|mã đơn|mã đơn hàng|invoice id|invoice no|invoice number|invoice|order id|số chứng từ|mã chứng từ",
    "ngày|ngày bán|ngày lập|date|ngày hóa đơn|ngày giao dịch|invoice date|order date|ngày chứng từ|ngày bán hàng",
    "chi nhánh|cửa hàng|branch|kho|store|địa điểm",
    "nhóm hàng|danh mục|category|product line|nhóm sản phẩm|tên hàng|mặt hàng|sản phẩm|product|tên sản phẩm|hàng hóa",
    "thanh toán|pttt|payment|payment method|phương thức thanh toán|hình thức thanh toán|kênh thanh toán",
    "số lượng|sl|quantity|qty|số lượng bán",
    "đơn giá|giá bán|unit price|price|đơn giá bán|đơn giá chưa thuế",
    "thuế|tiền thuế|vat|tax|thuế gtgt|thuế suất|thuế vat|tiền thuế gtgt|tax rate|vat rate|tax 5|tỷ lệ thuế|số tiền thuế",
    "tổng tiền|tổng thanh toán|tổng cộng|thành tiền|doanh thu|total|grand total|sales|amount|tổng tiền thanh toán|tổng sau thuế",
  ];
  const norm = (v) =>
    String(v ?? "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]/g, "");
  const aliases = keys.map((k) => k.split("|").map(norm));
  const clean = (v) => String(v ?? "").trim();
  const header = (v) => norm(v).replace(/(vnd|usd|dong|vnđ)$/, "");
  function suggest(row) {
    return aliases.map((list) => {
      let best = -1,
        score = Infinity;
      row.forEach((v, j) => {
        let ix = list.indexOf(header(v));
        if (ix >= 0 && ix < score) {
          best = j;
          score = ix;
        }
      });
      return best;
    });
  }
  function detect(rows) {
    let best = { i: 0, score: -1 };
    rows.forEach((r, i) => {
      if (!r || r.length < 2) return;
      const score = suggest(r).filter((j) => j >= 0).length;
      if (score > best.score) best = { i, score };
    });
    return best;
  }
  function fail(s) {
    throw new Error(s);
  }
  function amount(v, mode = "auto") {
    if (typeof v === "number") {
      if (
        !Number.isFinite(v) ||
        v < 0 ||
        Math.abs(v * 10000 - Math.round(v * 10000)) > 0.00001
      )
        fail("cần số không âm, tối đa 4 số lẻ");
      return v;
    }
    let s = clean(v)
      .replace(/^(?:USD|VND|₫|đ|\$)\s*|\s*(?:USD|VND|VNĐ|₫|đ|\$)$/gi, "")
      .trim();
    if (/^\d{1,3}(?:[\s\u00a0]\d{3})+(?:[.,]\d+)?$/.test(s))
      s = s.replace(/\s/g, "");
    if (/^\d+$/.test(s)) return Number(s);
    if (mode === "auto") {
      if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(s))
        fail(
          "số " + s + " chưa rõ dấu phân cách. Chọn kiểu số Việt Nam hoặc Mỹ.",
        );
      mode = s.lastIndexOf(",") > s.lastIndexOf(".") ? "vi" : "us";
      if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) mode = "vi";
      if (/^\d{1,3}(,\d{3}){2,}$/.test(s)) mode = "us";
    }
    const vi = mode === "vi";
    if (
      !(
        vi
          ? /^(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d{1,4})?$/
          : /^(?:\d+|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,4})?$/
      ).test(s)
    )
      fail("kiểm tra kiểu số hoặc ký hiệu tiền tệ");
    return Number(
      vi ? s.replaceAll(".", "").replace(",", ".") : s.replaceAll(",", ""),
    );
  }
  function date(v, order, epoch) {
    let s = clean(v),
      y,
      m,
      d;
    if (typeof v === "number") {
      const a = XLSX.SSF.parse_date_code(v, { date1904: epoch });
      if (!a) fail("ngày Excel không hợp lệ");
      ({ y, m, d } = a);
    } else {
      const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
      const pair = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
      if (iso) [, y, m, d] = iso;
      else if (pair) {
        if (
          order === "auto" &&
          +pair[1] !== +pair[2] &&
          +pair[1] <= 12 &&
          +pair[2] <= 12
        )
          fail(
            "ngày " + s + " chưa rõ thứ tự. Chọn ngày/tháng hoặc tháng/ngày.",
          );
        [, d, m, y] = pair;
        if (order === "mdy" || (order === "auto" && +m > 12)) [m, d] = [d, m];
      } else fail("ngày không hợp lệ");
    }
    let result = [y, m, d].map((a) => String(a).padStart(2, "0")).join("-");
    if (
      !/^\d{4}-\d\d-\d\d$/.test(result) ||
      isNaN(Date.parse(result)) ||
      new Date(result).toISOString().slice(0, 10) !== result
    )
      fail("ngày không tồn tại");
    return result;
  }
  // Infer only from unambiguous text in the same column. Numeric Excel cells
  // have no locale evidence, and a three-digit suffix alone proves nothing.
  function columnMode(rows, start, j) {
    const evidence = new Set();
    let mode = null,
      ambiguous = false;
    for (let i = start; i < rows.length; i++) {
      const cell = rows[i]?.[j];
      if (typeof cell !== "string") continue;
      const s = clean(cell);
      if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) {
        ambiguous = true;
        continue;
      }
      if (!/[.,]/.test(s) || s.endsWith("%")) continue;
      const valid = ["vi", "us"].filter((kind) => {
        try {
          amount(s, kind);
          return true;
        } catch {
          return false;
        }
      });
      if (valid.length !== 1 || (mode && mode !== valid[0])) return null;
      mode = valid[0];
      evidence.add(s);
    }
    return ambiguous && evidence.size >= 2 ? mode : null;
  }
  function convert(rows, c) {
    const result = parse(rows, c);
    // Only resolve an ambiguous number when the complete invoice totals disambiguate it.
    if (
      c.number === "auto" &&
      c.map[8] >= 0 &&
      c.map[6] >= 0 &&
      result.errors.some((e) => e.includes("dấu phân cách"))
    ) {
      const choices = ["vi", "us"].map((number) => ({
        ...parse(rows, { ...c, number }),
        number,
      }));
      const ok = choices.filter((x) => !x.errors.length);
      if (ok.length === 1) {
        const choice = ok[0];
        choice.warnings.push(
          "Đã đối chiếu cột tổng và chọn kiểu số " +
            (choice.number === "vi" ? "Việt Nam" : "Mỹ") +
            ".",
        );
        return choice;
      }
    }
    return result;
  }
  function parse(rows, c) {
    const { map, start, number, vat, missing, multi, epoch } = c;
    const used = map.filter((j) => j >= 0);
    if (new Set(used).size !== used.length)
      fail("Một cột nguồn chỉ được ghép một lần.");
    if (map[0] < 0 || map[1] < 0) fail("Cần ghép mã hóa đơn và ngày.");
    if (map[6] < 0 && map[8] < 0) fail("Cần đơn giá hoặc tổng tiền.");
    if (map[7] < 0 && !missing)
      fail("Thiếu cột thuế. Ghép cột hoặc xác nhận thuế bằng 0.");
    let order = c.order;
    if (order === "auto") {
      let directions = new Set();
      for (let i = start; i < rows.length; i++) {
        let pair = clean(rows[i]?.[map[1]]).match(
          /^(\d{1,2})[./-](\d{1,2})[./-]\d{4}$/,
        );
        if (pair && +pair[1] > 12) directions.add("dmy");
        if (pair && +pair[2] > 12) directions.add("mdy");
      }
      if (directions.size > 1)
        fail("Ngày tháng không nhất quán. Hãy chuẩn hóa về YYYY-MM-DD.");
      if (directions.size) order = [...directions][0];
    }
    const ids = new Map(),
      out = [],
      errors = [],
      warnings = new Set();
    const modes = {};
    if (number === "auto") {
      for (const j of [6, 7, 8]) {
        if (map[j] < 0) continue;
        const mode = columnMode(rows, start, map[j]);
        if (!mode) continue;
        modes[j] = mode;
        warnings.add(
          (head[j] || "Tổng tiền") +
            " dùng dấu " +
            (mode === "us" ? "chấm" : "phẩy") +
            " thập phân theo các số trong cùng cột.",
        );
      }
    }
    let sum = 0,
      duplicates = 0;
    if (map[5] < 0) warnings.add("Thiếu số lượng, dùng 1 cho mỗi dòng.");
    if (map[7] < 0) warnings.add("Đang tính thuế bằng 0.");
    if (map.slice(2, 5).includes(-1))
      warnings.add("Các trường phân loại chưa ghép được ghi là “Chưa rõ”.");
    const rateTitle = /thuesuat|taxrate|vatrate|tylethue/.test(
      norm(rows[start - 1]?.[map[7]]),
    );
    for (let i = start; i < rows.length; i++) {
      const row = rows[i] || [];
      if (!used.some((j) => clean(row[j]))) {
        if (row.some((v) => clean(v)))
          warnings.add("Bỏ qua dòng chỉ có dữ liệu ngoài các cột đã ghép.");
        continue;
      }
      try {
        const get = (j) => row[map[j]];
        const text = (j) => {
          let v = clean(get(j));
          if (!v || /^[=+@-]/.test(v) || /[\t\r\n]/.test(v))
            fail("thiếu hoặc sai trường " + head[j]);
          return v;
        };
        const num = (j) => {
          try {
            return amount(get(j), modes[j] || number);
          } catch (e) {
            fail((head[j] || "Tổng tiền") + " • " + e.message);
          }
        };
        // An inferred batch format is only a hint. Ambiguous dates require
        // an explicit format selected in the wizard (or a saved preference).
        let id = text(0),
          day = date(get(1), c.order, epoch);
        let [branch, group, payment] = [2, 3, 4].map((j) =>
          map[j] < 0 ? "Chưa rõ" : text(j),
        );
        if (["cash", "tienmat", "tm"].includes(norm(payment)))
          payment = "Tiền mặt";
        let qty = map[5] < 0 ? 1 : num(5);
        if (!Number.isSafeInteger(qty) || qty <= 0)
          fail("số lượng phải là số nguyên dương");
        let raw = get(7),
          pct = clean(raw).endsWith("%"),
          rate = null,
          tax = 0;
        if (map[7] >= 0) {
          if (!clean(raw) && !missing) fail("thiếu tiền thuế");
          if (!clean(raw)) warnings.add("Ô thuế trống được tính bằng 0.");
          else if (
            pct ||
            vat === "percent" ||
            vat === "ratio" ||
            (vat === "auto" && rateTitle)
          ) {
            if (vat === "money" && pct)
              fail("ô phần trăm không phải tiền thuế");
            const v = pct ? amount(clean(raw).slice(0, -1)) : num(7);
            if (!pct && vat === "auto" && v > 0 && v <= 1)
              fail("chọn thuế suất dạng 5 hoặc 0,05");
            rate = !pct && vat === "ratio" ? v : v / 100;
            if (rate > 1) fail("thuế suất vượt 100%");
          } else tax = Math.round(num(7) * 10000);
        }
        let supplied = map[8] < 0 ? null : Math.round(num(8) * 10000);
        let price;
        if (map[6] >= 0) price = num(6);
        else {
          const base = c.before
            ? supplied
            : rate === null
              ? supplied - tax
              : Math.round(supplied / (1 + rate));
          price = Math.round(base / qty) / 10000;
          warnings.add("Đơn giá được suy ra từ tổng và số lượng.");
        }
        if (price < 0) fail("tiền thuế lớn hơn tổng");
        let net = Math.round(price * qty * 10000);
        if (rate !== null) tax = Math.round(net * rate);
        const total = net + tax;
        if (!Number.isSafeInteger(total) || !Number.isSafeInteger(sum + total))
          fail("số tiền vượt giới hạn chính xác");
        if (supplied !== null && supplied !== (c.before ? net : total))
          fail(
            "tổng tiền không khớp. Kiểm tra trước/sau thuế hoặc bỏ ghép cột tổng.",
          );
        const key = id.toUpperCase(),
          signature = JSON.stringify([day, branch, payment]),
          old = ids.get(key);
        if (old) {
          if (!multi)
            fail("trùng mã " + id + ". Kiểm tra trước khi bật nhiều dòng.");
          if (old.signature !== signature)
            fail("cùng mã nhưng khác ngày, chi nhánh hoặc kênh");
          id = old.id;
          duplicates++;
        } else ids.set(key, { id, signature });
        sum += total;
        out.push([id, day, branch, group, payment, qty, price, tax / 10000]);
      } catch (e) {
        errors.push("Dòng " + (c.lines?.[i] ?? i + 1) + " • " + e.message);
      }
    }
    if (!out.length && !errors.length) fail("Không có dữ liệu sau tiêu đề.");
    if (duplicates)
      warnings.add(
        duplicates +
          " dòng dùng lại mã. Mỗi dòng được cộng một lần, kể cả các dòng giống nhau.",
      );
    return {
      out,
      errors,
      sum,
      warnings: [...warnings],
      count: ids.size,
      order,
    };
  }
  return { convert, detect, suggest, norm, amount, date };
})();
