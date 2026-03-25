(() => {
  const STORAGE_MENU_KEY = "menuItems.v1";
  const STORAGE_HISTORY_KEY = "history.v1";
  const RESTAURANT_NAME = "Madurai Briyani";

  /** @type {{id:string,name:string,priceCents:number,imageDataUrl?:string,imageUrl?:string}[]} */
  let menuItems = [];
  /** @type {{[itemId:string]: number}} */
  let currentBillItems = {};
  /** @type {{id:string,createdAt:string,items:{name:string,unitPriceCents:number,qty:number,lineTotalCents:number}[],subtotalCents:number,totalCents:number}[]} */
  let historyReceipts = [];
  let currentStatementId = "";
  let currentStatementCreatedAtISO = "";

  const el = {
    addItemForm: document.getElementById("addItemForm"),
    itemName: document.getElementById("itemName"),
    itemPrice: document.getElementById("itemPrice"),
    itemImage: document.getElementById("itemImage"),
    addItemError: document.getElementById("addItemError"),

    menuGrid: document.getElementById("menuGrid"),

    billLines: document.getElementById("billLines"),
    emptyBillState: document.getElementById("emptyBillState"),
    subtotalAmount: document.getElementById("subtotalAmount"),
    totalAmount: document.getElementById("totalAmount"),

    printBtn: document.getElementById("printBtn"),
    saveBillBtn: document.getElementById("saveBillBtn"),
    saveBillStatus: document.getElementById("saveBillStatus"),

    downloadStatementCsvBtn: document.getElementById("downloadStatementCsvBtn"),
    downloadStatementExcelBtn: document.getElementById("downloadStatementExcelBtn"),
    downloadStatementJsonBtn: document.getElementById("downloadStatementJsonBtn"),
    downloadStatementPdfBtn: document.getElementById("downloadStatementPdfBtn"),
    statementDownloadStatus: document.getElementById("statementDownloadStatus"),

    downloadHistoryCsvBtn: document.getElementById("downloadHistoryCsvBtn"),
    downloadHistoryExcelBtn: document.getElementById("downloadHistoryExcelBtn"),
    downloadHistoryJsonBtn: document.getElementById("downloadHistoryJsonBtn"),
    downloadHistoryPdfBtn: document.getElementById("downloadHistoryPdfBtn"),
    historyTableBody: document.getElementById("historyTableBody"),
    historyEmptyState: document.getElementById("historyEmptyState"),
    historyDownloadStatus: document.getElementById("historyDownloadStatus"),

    receiptRestaurant: document.getElementById("receiptRestaurant"),
    receiptBillNo: document.getElementById("receiptBillNo"),
    receiptDateTime: document.getElementById("receiptDateTime"),
  };

  function formatMoneyFromCents(cents) {
    const n = Number(cents) || 0;
    const value = n / 100;
    return `₹${value.toFixed(2)}`;
  }

  function centsToDecimalString(cents) {
    const n = Number(cents) || 0;
    return (n / 100).toFixed(2);
  }

  function toCents(price) {
    const n = Number(price);
    if (!Number.isFinite(n)) return null;
    // Avoid floating errors by rounding to 2 decimals first.
    return Math.round(n * 100);
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function makePlaceholderImageDataUrl(_name) {
    const initials = "MB";

    // Branded placeholder (works offline).
    const bg = "#6d121f";
    const fg = "#fef3c7";
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
        <rect width="100%" height="100%" fill="${bg}"/>
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
          font-size="140" font-family="Arial, Helvetica, sans-serif" font-weight="900" fill="${fg}">
          ${escapeHtml(initials || "•")}
        </text>
        <text x="50%" y="74%" dominant-baseline="middle" text-anchor="middle"
          font-size="34" font-family="Arial, Helvetica, sans-serif" font-weight="800" fill="${fg}" opacity="0.9">
          Madurai Briyani
        </text>
      </svg>
    `.trim();

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function normalizeItemName(name) {
    return String(name || "").trim().toLowerCase();
  }

  function findMenuItemIndexByName(name) {
    const norm = normalizeItemName(name);
    return menuItems.findIndex((m) => normalizeItemName(m.name) === norm);
  }

  function slugifyKeyword(s) {
    return String(s || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function buildImageQuery(itemName) {
    const raw = String(itemName || "").trim().toLowerCase();

    const keywords = [];
    let matched = false;

    const add = (kw) => {
      const v = slugifyKeyword(kw);
      if (!v) return;
      keywords.push(v);
    };

    const name = raw || "";
    if (!name) {
      matched = false;
    } else {
      if (name.includes("biryani") || name.includes("dum") || name.includes("dum-biryani")) {
        add("biryani");
        matched = true;
      }
      if (name.includes("dosa")) {
        add("dosa");
        matched = true;
      }
      if (name.includes("idli")) {
        add("idli");
        matched = true;
      }
      if (name.includes("parotta")) {
        add("parotta");
        matched = true;
      }
      if (name.includes("chicken")) {
        add("chicken-curry");
        matched = true;
      }
      if (name.includes("mutton")) {
        add("mutton-curry");
        matched = true;
      }
      if (name.includes("egg")) {
        add("egg-curry");
        matched = true;
      }
      if (name.includes("veg") || name.includes("vegetable")) {
        add("vegetarian");
        matched = true;
      }
      if (name.includes("sambar")) {
        add("sambar");
        matched = true;
      }
      if (name.includes("fried rice") || name.includes("fried-rice") || name.includes("rice")) {
        add("fried-rice");
        matched = true;
      }
    }

    if (!matched) {
      // Generic fallback for unknown item names.
      add("biryani");
      add("indian-food");
    } else {
      add("indian-food");
    }

    add("madurai");
    add("tamil-nadu");

    const uniq = [...new Set(keywords)];
    return uniq.slice(0, 10).join(",");
  }

  function getAutoMatchedImageUrl(name) {
    const query = buildImageQuery(name);
    if (!query) return "";
    // Public image source (browser displays it; we store the URL for reuse).
    // If the image fails, the tile falls back to the placeholder.
    return `https://source.unsplash.com/600x600/?${query}`;
  }

  function safeJsonParse(value, fallback) {
    try {
      const parsed = JSON.parse(value);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function loadMenuItems() {
    const raw = localStorage.getItem(STORAGE_MENU_KEY);
    if (!raw) return [];
    const parsed = safeJsonParse(raw, []);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((x) => {
        const id = String(x.id || "");
        const name = String(x.name || "").trim();
        const priceCents = Number(x.priceCents);
        const imageDataUrl = String(x.imageDataUrl || "");
        const imageUrl = String(x.imageUrl || "");
        if (!id || !name || !Number.isFinite(priceCents)) return null;
        return {
          id,
          name,
          priceCents,
          imageDataUrl,
          imageUrl,
        };
      })
      .filter(Boolean);
  }

  function persistMenuItems(items) {
    localStorage.setItem(STORAGE_MENU_KEY, JSON.stringify(items));
  }

  function createMenuTile(item) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "menu-tile";
    tile.dataset.itemId = item.id;

    const img = document.createElement("img");
    const imgSrc = item.imageDataUrl || item.imageUrl || makePlaceholderImageDataUrl(item.name);
    img.src = imgSrc;
    img.alt = item.name;
    img.loading = "lazy";
    img.onerror = () => {
      img.onerror = null;
      img.src = makePlaceholderImageDataUrl(item.name);
    };
    tile.appendChild(img);

    const overlay = document.createElement("div");
    overlay.className = "menu-overlay";
    overlay.innerHTML = `
      <div class="menu-name">${escapeHtml(item.name)}</div>
      <div class="menu-price">${formatMoneyFromCents(item.priceCents)}</div>
    `;
    tile.appendChild(overlay);

    const badge = document.createElement("div");
    badge.className = "menu-qty-badge";
    badge.setAttribute("aria-hidden", "true");
    tile.appendChild(badge);

    return tile;
  }

  function renderMenu() {
    el.menuGrid.innerHTML = "";
    if (!menuItems.length) {
      el.menuGrid.innerHTML = `<div class="empty-state" style="margin-top:0;">Add items to build your menu.</div>`;
      return;
    }

    for (const item of menuItems) {
      el.menuGrid.appendChild(createMenuTile(item));
    }

    // If a bill is already in progress, keep the tile badges in sync.
    syncMenuQtyBadges();
  }

  function setCurrentBillTotals() {
    let subtotalCents = 0;
    for (const itemId of Object.keys(currentBillItems)) {
      const qty = currentBillItems[itemId] || 0;
      const item = menuItems.find((m) => m.id === itemId);
      if (!item || qty <= 0) continue;
      subtotalCents += item.priceCents * qty;
    }

    el.subtotalAmount.textContent = formatMoneyFromCents(subtotalCents);
    el.totalAmount.textContent = formatMoneyFromCents(subtotalCents);
  }

  function renderBillLines() {
    const activeItemIds = Object.keys(currentBillItems).filter((id) => (currentBillItems[id] || 0) > 0);
    if (!activeItemIds.length) {
      el.billLines.innerHTML = "";
      el.emptyBillState.style.display = "block";
      setCurrentBillTotals();
      return;
    }

    el.emptyBillState.style.display = "none";
    el.billLines.innerHTML = "";

    for (const itemId of activeItemIds) {
      const item = menuItems.find((m) => m.id === itemId);
      const qty = currentBillItems[itemId] || 0;
      if (!item || qty <= 0) continue;

      const lineTotalCents = item.priceCents * qty;

      const line = document.createElement("div");
      line.className = "bill-line";
      line.dataset.itemId = itemId;
      line.innerHTML = `
        <div class="bill-line-top">
          <div>
            <div class="bill-line-name">${escapeHtml(item.name)}</div>
            <div class="bill-line-price">Unit: ${formatMoneyFromCents(item.priceCents)}</div>
          </div>
        </div>
        <div class="bill-line-bottom">
          <div class="qty-controls">
            <button class="qty-btn qty-minus" type="button" aria-label="Decrease quantity">-</button>
            <div class="qty-value" aria-label="Quantity">${qty}</div>
            <button class="qty-btn qty-plus" type="button" aria-label="Increase quantity">+</button>
          </div>
          <div class="line-total">${formatMoneyFromCents(lineTotalCents)}</div>
        </div>
      `;

      el.billLines.appendChild(line);
    }

    setCurrentBillTotals();
    syncMenuQtyBadges();
  }

  function syncMenuQtyBadges() {
    const tiles = el.menuGrid.querySelectorAll(".menu-tile");
    for (const tile of tiles) {
      const itemId = tile.dataset.itemId;
      const qty = currentBillItems[itemId] || 0;
      const item = menuItems.find((m) => m.id === itemId);
      const badge = tile.querySelector(".menu-qty-badge");

      if (!item || qty <= 0) {
        tile.classList.remove("has-qty");
        if (badge) badge.textContent = "";
        continue;
      }

      tile.classList.add("has-qty");
      if (badge) badge.textContent = `Qty ${qty} | ${formatMoneyFromCents(item.priceCents * qty)}`;
    }
  }

  function addToCurrentBill(itemId, delta) {
    const item = menuItems.find((m) => m.id === itemId);
    if (!item) return;

    const currentQty = currentBillItems[itemId] || 0;
    const nextQty = currentQty + delta;

    if (nextQty <= 0) {
      delete currentBillItems[itemId];
    } else {
      currentBillItems[itemId] = nextQty;
    }

    renderBillLines();
  }

  function loadHistoryReceipts() {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = safeJsonParse(raw, []);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((r) => {
        const id = String(r.id || "");
        const createdAt = String(r.createdAt || "");
        const subtotalCents = Number(r.subtotalCents);
        const totalCents = Number(r.totalCents);
        const items = Array.isArray(r.items) ? r.items : [];
        if (!id || !createdAt || !Number.isFinite(subtotalCents) || !Number.isFinite(totalCents)) return null;

        const cleanedItems = items
          .map((it) => {
            const name = String(it.name || "").trim();
            const unitPriceCents = Number(it.unitPriceCents);
            const qty = Number(it.qty);
            const lineTotalCents = Number(it.lineTotalCents);
            if (!name || !Number.isFinite(unitPriceCents) || !Number.isFinite(qty) || qty <= 0) return null;
            return { name, unitPriceCents, qty, lineTotalCents: Number.isFinite(lineTotalCents) ? lineTotalCents : unitPriceCents * qty };
          })
          .filter(Boolean);

        return {
          id,
          createdAt,
          items: cleanedItems,
          subtotalCents,
          totalCents,
        };
      })
      .filter(Boolean);
  }

  function persistHistoryReceipts(receipts) {
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(receipts));
  }

  function formatReceiptDate(createdAt) {
    const dt = new Date(createdAt);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleString();
  }

  function csvEscape(value) {
    const str = String(value ?? "");
    if (/[",\n\r]/.test(str)) {
      return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
  }

  function downloadTextFile(filename, text, mimeType) {
    const blob = new Blob([text], { type: mimeType || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function buildHistoryCsv(receipts) {
    const header = [
      "ReceiptId",
      "CreatedAtISO",
      "ItemName",
      "UnitPrice",
      "Qty",
      "LineTotal",
      "ReceiptSubtotal",
      "ReceiptTotal",
    ];

    const rows = [header.join(",")];

    for (const receipt of receipts) {
      const receiptId = receipt.id;
      const createdAtISO = receipt.createdAt;
      const receiptSubtotal = centsToDecimalString(receipt.subtotalCents);
      const receiptTotal = centsToDecimalString(receipt.totalCents);

      for (const item of receipt.items || []) {
        rows.push(
          [
            csvEscape(receiptId),
            csvEscape(createdAtISO),
            csvEscape(item.name),
            csvEscape(centsToDecimalString(item.unitPriceCents)),
            csvEscape(String(item.qty)),
            csvEscape(centsToDecimalString(item.lineTotalCents)),
            csvEscape(receiptSubtotal),
            csvEscape(receiptTotal),
          ].join(","),
        );
      }
    }

    // Excel sometimes struggles with UTF-8 without a BOM.
    return `\ufeff${rows.join("\r\n")}\r\n`;
  }

  function tsvEscape(value) {
    return String(value ?? "")
      .replaceAll("\t", " ")
      .replaceAll("\r", " ")
      .replaceAll("\n", " ");
  }

  function buildReceiptsTsv(receipts) {
    const header = [
      "ReceiptId",
      "CreatedAtISO",
      "ItemName",
      "UnitPrice",
      "Qty",
      "LineTotal",
      "ReceiptSubtotal",
      "ReceiptTotal",
    ];

    const rows = [header.join("\t")];

    for (const receipt of receipts) {
      const receiptId = receipt.id;
      const createdAtISO = receipt.createdAt;
      const receiptSubtotal = centsToDecimalString(receipt.subtotalCents);
      const receiptTotal = centsToDecimalString(receipt.totalCents);

      for (const item of receipt.items || []) {
        rows.push(
          [
            tsvEscape(receiptId),
            tsvEscape(createdAtISO),
            tsvEscape(item.name),
            tsvEscape(centsToDecimalString(item.unitPriceCents)),
            tsvEscape(String(item.qty)),
            tsvEscape(centsToDecimalString(item.lineTotalCents)),
            tsvEscape(receiptSubtotal),
            tsvEscape(receiptTotal),
          ].join("\t"),
        );
      }
    }

    // Excel sometimes struggles without BOM.
    return `\ufeff${rows.join("\r\n")}\r\n`;
  }

  function buildReceiptsJson(receipts) {
    return JSON.stringify(
      {
        exportedAtISO: new Date().toISOString(),
        receipts,
      },
      null,
      2,
    );
  }

  function setStatementDownloadStatus(message, isSuccess) {
    if (!el.statementDownloadStatus) return;
    el.statementDownloadStatus.textContent = message || "";
    if (isSuccess) el.statementDownloadStatus.classList.add("success");
    else el.statementDownloadStatus.classList.remove("success");
  }

  function withPrintMode(mode) {
    const isHistory = mode === "history";

    if (isHistory) {
      document.body.classList.add("print-history-mode");
      window.addEventListener(
        "afterprint",
        () => {
          document.body.classList.remove("print-history-mode");
        },
        { once: true },
      );
    } else {
      document.body.classList.remove("print-history-mode");
    }

    window.print();
  }

  function computeReceiptFromCurrentBill() {
    const activeItemIds = Object.keys(currentBillItems).filter((id) => (currentBillItems[id] || 0) > 0);
    const items = [];
    let subtotalCents = 0;

    for (const itemId of activeItemIds) {
      const item = menuItems.find((m) => m.id === itemId);
      const qty = currentBillItems[itemId] || 0;
      if (!item || qty <= 0) continue;

      const lineTotalCents = item.priceCents * qty;
      items.push({
        name: item.name,
        unitPriceCents: item.priceCents,
        qty,
        lineTotalCents,
      });
      subtotalCents += lineTotalCents;
    }

    const totalCents = subtotalCents;
    return {
      id: currentStatementId || createId(),
      createdAt: currentStatementCreatedAtISO || new Date().toISOString(),
      items,
      subtotalCents,
      totalCents,
    };
  }

  function renderHistoryTable() {
    el.historyTableBody.innerHTML = "";
    const receipts = historyReceipts || [];

    if (!receipts.length) {
      el.historyEmptyState.style.display = "block";
      return;
    }

    el.historyEmptyState.style.display = "none";

    for (const receipt of receipts) {
      const totalQty = (receipt.items || []).reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(formatReceiptDate(receipt.createdAt))}</td>
        <td>${escapeHtml(String(totalQty))}</td>
        <td>${escapeHtml(formatMoneyFromCents(receipt.subtotalCents))}</td>
        <td>${escapeHtml(formatMoneyFromCents(receipt.totalCents))}</td>
      `;
      el.historyTableBody.appendChild(tr);
    }
  }

  function setReceiptHeaderFromCurrentStatement(receiptLike) {
    const receiptId = String(receiptLike?.id || currentStatementId || "");
    const createdAt = String(receiptLike?.createdAt || currentStatementCreatedAtISO || "");

    const suffix = receiptId.replace(/[^a-z0-9]/gi, "").slice(-4).toUpperCase();
    const billNo = suffix ? `BILL-${suffix.padStart(4, "0")}` : "BILL-0001";

    el.receiptBillNo.textContent = billNo;

    const dt = new Date(createdAt);
    el.receiptDateTime.textContent = Number.isNaN(dt.getTime()) ? "--" : dt.toLocaleString();
  }

  function resetCurrentStatementMeta() {
    currentStatementId = createId();
    currentStatementCreatedAtISO = new Date().toISOString();
    setReceiptHeaderFromCurrentStatement({
      id: currentStatementId,
      createdAt: currentStatementCreatedAtISO,
    });
  }

  function touchCurrentStatementTime() {
    if (!currentStatementId) currentStatementId = createId();
    currentStatementCreatedAtISO = new Date().toISOString();
    setReceiptHeaderFromCurrentStatement({
      id: currentStatementId,
      createdAt: currentStatementCreatedAtISO,
    });
  }

  function initEmptyBillUI() {
    el.billLines.innerHTML = "";
    el.emptyBillState.style.display = "block";
    el.subtotalAmount.textContent = formatMoneyFromCents(0);
    el.totalAmount.textContent = formatMoneyFromCents(0);
  }

  function showAddItemError(message) {
    el.addItemError.textContent = message || "";
  }

  function setAddItemFormBusy(isBusy) {
    el.addItemForm.querySelector("button[type='submit']").disabled = isBusy;
  }

  function createId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return `item_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }

  async function readImageFileAsDataUrl(file) {
    if (!file) return null;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read image."));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  }

  async function onAddItemSubmit(e) {
    e.preventDefault();
    showAddItemError("");

    const name = String(el.itemName.value || "").trim();
    const priceCents = toCents(el.itemPrice.value);

    if (!name) return showAddItemError("Please enter an item name.");
    if (priceCents === null || priceCents < 0) return showAddItemError("Please enter a valid price.");

    const existingIndex = findMenuItemIndexByName(name);

    setAddItemFormBusy(true);
    try {
      const imageFile = el.itemImage.files && el.itemImage.files[0] ? el.itemImage.files[0] : null;
      const uploadedImageDataUrl = (await readImageFileAsDataUrl(imageFile)) || "";

      if (existingIndex >= 0) {
        // Reuse existing image for the same item name.
        menuItems[existingIndex].priceCents = priceCents;
        if (uploadedImageDataUrl) {
          menuItems[existingIndex].imageDataUrl = uploadedImageDataUrl;
          menuItems[existingIndex].imageUrl = "";
        }
      } else {
        const newItem = {
          id: createId(),
          name,
          priceCents,
          imageDataUrl: uploadedImageDataUrl,
          imageUrl: uploadedImageDataUrl ? "" : getAutoMatchedImageUrl(name),
        };
        menuItems = [newItem, ...menuItems];
      }

      persistMenuItems(menuItems);
      renderMenu();

      // Reset form.
      el.itemName.value = "";
      el.itemPrice.value = "";
      el.itemImage.value = "";
    } catch (err) {
      showAddItemError(err instanceof Error ? err.message : "Failed to add item.");
    } finally {
      setAddItemFormBusy(false);
    }
  }

  function bindAddItemForm() {
    if (!el.addItemForm) return;
    el.addItemForm.addEventListener("submit", onAddItemSubmit);
  }

  function init() {
    menuItems = loadMenuItems();
    renderMenu();
    currentBillItems = {};
    initEmptyBillUI();
    resetCurrentStatementMeta();
    if (el.receiptRestaurant) {
      el.receiptRestaurant.textContent = RESTAURANT_NAME;
    }
    renderBillLines();
    setCurrentBillTotals();
    bindAddItemForm();

    historyReceipts = loadHistoryReceipts();
    renderHistoryTable();

    const setHistoryDownloadStatus = (message, isSuccess) => {
      if (!el.historyDownloadStatus) return;
      el.historyDownloadStatus.textContent = message || "";
      if (isSuccess) el.historyDownloadStatus.classList.add("success");
      else el.historyDownloadStatus.classList.remove("success");
    };

    const getStampFromISO = (iso) => {
      const dt = new Date(iso || new Date().toISOString());
      return dt.toISOString().replace(/[:.]/g, "-");
    };

    const downloadHistoryCsv = () => {
      if (!historyReceipts || !historyReceipts.length) {
        setHistoryDownloadStatus("No history to download.", false);
        return;
      }
      const stamp = getStampFromISO(historyReceipts[0]?.createdAt);
      const filename = `billing_history_${stamp}.csv`;
      const csv = buildHistoryCsv(historyReceipts);
      downloadTextFile(filename, csv, "text/csv;charset=utf-8");
      setHistoryDownloadStatus(`Downloaded CSV (${historyReceipts.length} receipts).`, true);
    };

    const downloadHistoryExcel = () => {
      if (!historyReceipts || !historyReceipts.length) {
        setHistoryDownloadStatus("No history to download.", false);
        return;
      }
      const stamp = getStampFromISO(historyReceipts[0]?.createdAt);
      const filename = `billing_history_${stamp}.tsv`;
      const tsv = buildReceiptsTsv(historyReceipts);
      downloadTextFile(filename, tsv, "text/tab-separated-values;charset=utf-8");
      setHistoryDownloadStatus(`Downloaded Excel file (${historyReceipts.length} receipts).`, true);
    };

    const downloadHistoryJson = () => {
      if (!historyReceipts || !historyReceipts.length) {
        setHistoryDownloadStatus("No history to download.", false);
        return;
      }
      const stamp = getStampFromISO(historyReceipts[0]?.createdAt);
      const filename = `billing_history_${stamp}.json`;
      const json = buildReceiptsJson(historyReceipts);
      downloadTextFile(filename, json, "application/json;charset=utf-8");
      setHistoryDownloadStatus(`Downloaded JSON (${historyReceipts.length} receipts).`, true);
    };

    if (el.downloadHistoryCsvBtn) el.downloadHistoryCsvBtn.addEventListener("click", downloadHistoryCsv);
    if (el.downloadHistoryExcelBtn) el.downloadHistoryExcelBtn.addEventListener("click", downloadHistoryExcel);
    if (el.downloadHistoryJsonBtn) el.downloadHistoryJsonBtn.addEventListener("click", downloadHistoryJson);
    if (el.downloadHistoryPdfBtn) {
      el.downloadHistoryPdfBtn.addEventListener("click", () => withPrintMode("history"));
    }

    // Print statement.
    if (el.printBtn) {
      el.printBtn.addEventListener("click", () => {
        touchCurrentStatementTime();
        withPrintMode("statement");
      });
    }

    const downloadCurrentReceipt = () => {
      const activeItemIds = Object.keys(currentBillItems).filter((id) => (currentBillItems[id] || 0) > 0);
      if (!activeItemIds.length) {
        setStatementDownloadStatus("Bill is empty. Add items before downloading.", false);
        return null;
      }
      try {
        touchCurrentStatementTime();
        return computeReceiptFromCurrentBill();
      } catch (err) {
        setStatementDownloadStatus(err instanceof Error ? err.message : "Failed to build statement.", false);
        return null;
      }
    };

    const downloadStatementCsv = () => {
      const receipt = downloadCurrentReceipt();
      if (!receipt) return;
      const stamp = getStampFromISO(receipt.createdAt);
      const filename = `current_bill_${stamp}.csv`;
      const csv = buildHistoryCsv([receipt]);
      downloadTextFile(filename, csv, "text/csv;charset=utf-8");
      setStatementDownloadStatus("Downloaded statement CSV.", true);
    };

    const downloadStatementExcel = () => {
      const receipt = downloadCurrentReceipt();
      if (!receipt) return;
      const stamp = getStampFromISO(receipt.createdAt);
      const filename = `current_bill_${stamp}.tsv`;
      const tsv = buildReceiptsTsv([receipt]);
      downloadTextFile(filename, tsv, "text/tab-separated-values;charset=utf-8");
      setStatementDownloadStatus("Downloaded Excel file (TSV).", true);
    };

    const downloadStatementJson = () => {
      const receipt = downloadCurrentReceipt();
      if (!receipt) return;
      const stamp = getStampFromISO(receipt.createdAt);
      const filename = `current_bill_${stamp}.json`;
      const json = buildReceiptsJson([receipt]);
      downloadTextFile(filename, json, "application/json;charset=utf-8");
      setStatementDownloadStatus("Downloaded statement JSON.", true);
    };

    if (el.downloadStatementCsvBtn) el.downloadStatementCsvBtn.addEventListener("click", downloadStatementCsv);
    if (el.downloadStatementExcelBtn) el.downloadStatementExcelBtn.addEventListener("click", downloadStatementExcel);
    if (el.downloadStatementJsonBtn) el.downloadStatementJsonBtn.addEventListener("click", downloadStatementJson);
    if (el.downloadStatementPdfBtn) {
      el.downloadStatementPdfBtn.addEventListener("click", () => {
        touchCurrentStatementTime();
        withPrintMode("statement");
      });
    }

    // Save receipt to history.
    if (el.saveBillBtn) {
      el.saveBillBtn.addEventListener("click", () => {
        const activeItemIds = Object.keys(currentBillItems).filter((id) => (currentBillItems[id] || 0) > 0);
        el.saveBillStatus.textContent = "";

        if (!activeItemIds.length) {
          el.saveBillStatus.textContent = "Bill is empty. Add items before saving.";
          return;
        }

        try {
          touchCurrentStatementTime();
          const receipt = computeReceiptFromCurrentBill();
          historyReceipts = [receipt, ...(historyReceipts || [])].slice(0, 200);
          persistHistoryReceipts(historyReceipts);
          renderHistoryTable();

          // Reset current bill.
          currentBillItems = {};
          resetCurrentStatementMeta();
          renderBillLines();
          setCurrentBillTotals();

          el.saveBillStatus.textContent = `Saved. Total: ${formatMoneyFromCents(receipt.totalCents)}`;
          el.saveBillStatus.classList.add("success");
        } catch (err) {
          el.saveBillStatus.textContent = err instanceof Error ? err.message : "Failed to save bill.";
          el.saveBillStatus.classList.remove("success");
        }
      });
    }

    // Click-to-add ordering (menu tiles + cart +/- controls).
    el.menuGrid.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest("button.menu-tile");
      if (!btn) return;
      const itemId = btn.dataset.itemId;
      if (!itemId) return;
      addToCurrentBill(itemId, 1);
    });

    el.billLines.addEventListener("click", (e) => {
      const targetBtn = e.target.closest && e.target.closest("button");
      if (!targetBtn) return;
      const line = e.target.closest && e.target.closest(".bill-line");
      if (!line) return;
      const itemId = line.dataset.itemId;
      if (!itemId) return;

      if (targetBtn.classList.contains("qty-plus")) addToCurrentBill(itemId, 1);
      if (targetBtn.classList.contains("qty-minus")) addToCurrentBill(itemId, -1);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

