(() => {
  const wizard = $("#wizard"),
    fields = [...head, "Tổng tiền"],
    controls = fields.map((label, i) => {
      const slot = document.createElement("label"),
        select = document.createElement("select");
      slot.textContent = label + (i < 2 ? " *" : "");
      select.id = "map" + i;
      slot.append(select);
      $("#mapping").append(slot);
      return select;
    });
  let book, sourceName, rows, key, ready, pasted, epoch;
  function msg(id, value) {
    $(id).textContent = value;
  }
  function resetPreview() {
    ready = null;
    $("#accept").disabled = true;
    for (const id of ["#summary", "#problems", "#hints", "#preview"])
      msg(id, "");
  }
  function readSheet(sheet) {
    if (!sheet?.["!ref"]) return [];
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    if (
      range.e.r > 100000 ||
      range.e.c > 500 ||
      (range.e.r + 1) * (range.e.c + 1) > 2500000
    )
      throw Error("Vùng quá rộng. Hãy chọn và dán riêng bảng dữ liệu.");
    const raw = [];
    for (let i = 0; i <= range.e.r; i++) {
      const row = [];
      for (let j = 0; j <= range.e.c; j++) {
        let cell = sheet[XLSX.utils.encode_cell({ r: i, c: j })],
          value = cell?.v;
        if (cell?.t === "e") value = "#LỖI";
        if (typeof value === "number" && cell.z?.includes("%"))
          value = String(Number((value * 100).toFixed(8))) + "%";
        else if (typeof value === "number" && /^0{2,}$/.test(cell.z))
          value = cell.w;
        row.push(value ?? "");
      }
      raw.push(row);
    }
    return raw;
  }
  function preview() {
    resetPreview();
    if (!key) return;
    try {
      const config = {
        start: +$("#line").value,
        map: controls.map((x) => +x.value),
        vat: $("#vat").value,
        order: $("#order").value,
        number: $("#number").value,
        before: $("#basis").value === "before",
        multi: $("#multi").checked,
        missing: $("#missing").checked,
        epoch,
      };
      let { out, errors, sum, warnings, count, order } = Ledger.convert(
        rows,
        config,
      );
      const note = errors.length ? " • chỉ tính dòng hợp lệ" : "";
      msg(
        "#summary",
        fmt(out.length, 0) +
          " dòng · " +
          fmt(count, 0) +
          " hóa đơn · Tổng " +
          money(sum) +
          note,
      );
      if (errors.length)
        msg(
          "#problems",
          errors.length +
            " lỗi\n" +
            errors.slice(0, 6).join("\n") +
            (errors.length > 6
              ? "\n… và " + (errors.length - 6) + " lỗi khác"
              : ""),
        );
      if (order !== "auto" && config.order === "auto") {
        const ambiguous = errors.some((e) => e.includes("chưa rõ thứ tự"));
        warnings.push(
          (ambiguous
            ? "Gợi ý từ các ngày không mơ hồ: "
            : "Ngày tự nhận diện theo ") +
            (order === "mdy" ? "tháng/ngày/năm" : "ngày/tháng/năm") +
            (ambiguous
              ? ". Hãy chọn đúng thứ tự ngày trước khi nhập."
              : "."),
        );
      }
      if (config.map[7] >= 0 && config.vat === "auto")
        warnings.push(
          "Thuế tự động: ô % và cột thuế suất tính theo tỷ lệ, số thường là tiền thuế.",
        );
      msg("#hints", warnings.join("\n"));
      let table = $("#preview");
      for (const [i, row] of [
        [...head, "Tổng"],
        ...out
          .slice(0, 5)
          .map((r) => [
            ...r.slice(0, 6),
            fmt(r[6], 4),
            fmt(r[7], 4),
            money(total(r)),
          ]),
      ].entries()) {
        const tr = table.insertRow();
        for (let v of row) {
          let td = document.createElement(i ? "td" : "th");
          td.textContent = v;
          tr.append(td);
        }
      }
      if (!errors.length) {
        ready = { out, config };
        $("#accept").disabled = false;
      }
    } catch (e) {
      msg("#problems", e.message);
    }
  }
  function configure(useSaved = true) {
    resetPreview();
    key = null;
    const i = +$("#line").value - 1,
      h = rows[i];
    if (!h?.some((v) => String(v).trim())) {
      msg("#problems", "Chọn đúng số dòng chứa tên cột.");
      return;
    }
    // Only persist positions and options, never cell contents or raw labels.
    let hash = 2166136261;
    for (const ch of JSON.stringify(h))
      hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
    key = "aqua:v2:" + hash;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(key));
    } catch {}
    $("#forget").hidden = !saved;
    if (!useSaved) saved = null;
    $("#remember").checked = !!saved;
    const match = saved?.map || Ledger.suggest(h);
    controls.forEach((s, j) => {
      s.replaceChildren(
        new Option("— Không ghép —", "-1"),
        ...h.map(
          (v, k) =>
            new Option(
              XLSX.utils.encode_col(k) + " · " + (v || "Cột trống"),
              String(k),
            ),
        ),
      );
      s.value = String(match[j]);
    });
    for (let id of ["number", "order", "vat"])
      $("#" + id).value = saved?.[id] || "auto";
    $("#basis").value = saved?.before ? "before" : "after";
    for (let id of ["missing", "multi"]) $("#" + id).checked = !!saved?.[id];
    preview();
  }
  function switchSheet() {
    resetPreview();
    key = null;
    try {
      rows = readSheet(book.Sheets[$("#tab").value]);
      $("#line").max = rows.length;
      $("#line").value = Ledger.detect(rows).i + 1;
      configure();
    } catch (e) {
      msg("#problems", e.message);
    }
  }
  function open(w, name, paste) {
    book = w;
    sourceName = name;
    pasted = paste;
    epoch = !!book.Workbook?.WBProps?.date1904;
    if (!book.SheetNames.length) throw Error("Không tìm thấy trang tính.");
    let best = -1,
      selected;
    for (const sheet of book.SheetNames) {
      const ws = book.Sheets[sheet];
      if (!ws?.["!ref"]) continue;
      const box = XLSX.utils.decode_range(ws["!ref"]);
      const range = {
        s: { r: 0, c: 0 },
        e: { r: Math.min(99, box.e.r), c: Math.min(500, box.e.c) },
      };
      const sample = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        range,
        defval: "",
        blankrows: false,
      });
      let score =
        Ledger.detect(sample).score +
        (Ledger.norm(sheet) === "hoadon" ? 0.1 : 0);
      if (score > best) {
        best = score;
        selected = sheet;
      }
    }
    $("#tab").replaceChildren(...book.SheetNames.map((x) => new Option(x, x)));
    $("#tab").value = selected || book.SheetNames[0];
    msg(
      "#origin",
      name +
        " • Xem trước tối đa 5 dòng hợp lệ. Bảng hiện tại được giữ đến khi xác nhận.",
    );
    if (paste) $("#sheet").close();
    switchSheet();
    wizard.showModal();
    wizard.scrollTop = 0;
  }
  $("#tab").onchange = switchSheet;
  $("#line").oninput = () => configure();
  $("#guess").onclick = () => configure(false);
  $("#forget").onclick = () => {
    try {
      localStorage.removeItem(key);
      configure();
    } catch {
      msg("#problems", "Không thể xóa cấu hình.");
    }
  };
  for (let el of [
    ...controls,
    ...wizard.querySelectorAll("#order,#number,#vat,#basis,#missing,#multi"),
  ])
    el.onchange = preview;
  $("#back").onclick = () => {
    wizard.close();
    if (pasted) $("#sheet").showModal();
  };
  $("#accept").onclick = () => {
    if (!ready || !replaceOK()) return;
    if ($("#remember").checked) {
      try {
        const { start, epoch, ...prefs } = ready.config;
        localStorage.setItem(key, JSON.stringify(prefs));
      } catch {
        msg(
          "#problems",
          "Không lưu được cấu hình. Hãy bỏ chọn lưu và thử lại.",
        );
        return;
      }
    }
    dirty = pasted;
    load(ready.out, sourceName);
    if (pasted) $("textarea").value = "";
    wizard.close();
    window.scrollTo(0, 0);
  };
  wizard.onclose = () => {
    ready = null;
    rows = null;
    book = null;
  };
  $("#file").onchange = async (e) => {
    let f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      let csv = /\.(csv|tsv)$/i.test(f.name);
      const w = XLSX.read(csv ? await f.text() : await f.arrayBuffer(), {
        type: csv ? "string" : "array",
        cellNF: true,
        raw: true,
        FS: /\.tsv$/i.test(f.name) ? "\t" : undefined,
      });
      open(w, f.name, false);
    } catch (e) {
      msg("#error", "Chưa nhập. " + e.message);
    }
  };
  $("#apply").onclick = () => {
    try {
      const raw = $("textarea").value;
      if (!raw.includes("\t"))
        throw Error("Hãy sao chép cả bảng có các cột và tiêu đề.");
      open(
        XLSX.read(raw, { type: "string", raw: true, FS: "\t" }),
        "Bảng đã dán",
        true,
      );
    } catch (e) {
      msg("#issue", e.message);
    }
  };
})();
