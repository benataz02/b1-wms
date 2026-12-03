# B1 WMS demo — design

Date: 2026-12-03 · Status: draft for approval

## Intent
A small, good-looking web warehouse app for SAP Business One, built to show the boss what a modern
WMS front end on the Service Layer (SL) looks like. Success = a smooth live demo on real-looking data,
plus the ability to flip it to the real SL later. Not a production WMS.

## Goals
- 4 screens: Dashboard, Receive (PO → Goods Receipt PO), Pick & ship (Sales Order → Delivery), Stock lookup.
- Fiori look via UI5 Web Components for React.
- Runs fully offline in **demo mode** on a snapshot of the real company's data; one setting switches to **live mode** against SL.

## Non-goals
Bins (the company has none: 4 warehouses 01/02/03/EXT, bins disabled), batches/serials, warehouse
transfers, printing/labels, users/roles, pick lists, camera scanning, mobile app packaging, production deployment.

## Anti-goals
- Posting anything to the production company during development or the demo. Demo mode never calls SL; the builder never writes through the Confire MCP.
- A demo that can fail live because of network, SL session or certificate issues.

## Constraints
- Stack: React + Vite + `@ui5/webcomponents-react`, pnpm. Use the `ui5-wcr` MCP (`@ui5/webcomponents-react-mcp`) for component usage; reconnect it with `/mcp` if down.
- The only SAP access during development is the Confire MCP (read-only use). It reads the same SL v2, so its JSON has SL's shape (`@odata.etag`, `DocumentLines`, enums like `bost_Open`, `tYES`).
- The SL is not reachable from the dev machine, so live mode cannot be tested end-to-end here; it is built against the documented SL v2 API and verified only by unit tests of the payloads.
- Location: `C:\Users\bazkarate\dev\b1-wms`, run with `pnpm dev`.

## Approaches
- **A. React + UI5 Web Components SPA, Vite proxy to SL, demo mode from fixtures — chosen.** Matches the configured UI5 MCP and the existing `configweb` React/Vite stack; demo mode makes the presentation safe.
- B. A + Express server holding the SL session — safer credentials, more code than a demo needs.
- C. Classic SAPUI5 with OData V4 model bound to SL — most SAP-native, but hard to fake a demo mode and doesn't use the configured MCP.

## Design
**Data layer.** One module exposes `get(path)` / `post(path, body)` with SL v2 paths (`/b1s/v2/...`).
Two implementations behind it, picked by `VITE_MODE=demo|live`:
- *live*: `fetch` through the Vite dev proxy (`/b1s` → `SL_URL` from `.env`, `secure:false` for SL's self-signed cert). Login screen posts `/Login` {CompanyDB, UserName, Password}; the B1SESSION/ROUTEID cookies ride along. On 401, back to login.
- *demo*: answers the few queries the screens use from JSON fixtures in `src/demo/fixtures/`, keeps changes in memory (posting a receipt lowers the PO's open quantities and raises stock), and returns a fake DocNum. No login screen (or a pre-filled one that accepts anything).

**Fixtures.** Captured once by the builder through Confire `b1_read` (read-only): ~20 open POs and ~20 open SOs with lines, the items on them with `ItemWarehouseInfoCollection` (InStock, Committed, Ordered per warehouse), the 4 warehouses. Trimmed to the fields the app uses. Real names stay; the repo is local.
Real data is messy (149/151 open POs and 195/212 open SOs are past due, oldest SO from 2022, some due dates in 2028+), so the capture picks the **most recent** ~20 POs and ~20 SOs, and demo mode **shifts due dates relative to the demo day** (keeping each document's original spread, ending with a few overdue, some due today, and the rest upcoming). Dashboard counts come from the fixtures, so tiles and lists agree.

**Screens.**
1. *Dashboard* — tiles: open POs, open SOs, overdue POs/SOs (DocDueDate < today), deliveries due today; two short lists (next to receive / next to ship) linking to the screens below.
2. *Receive* — list of open POs (search by DocNum/vendor) → PO lines with open quantity (`RemainingOpenQuantity`), editable "received" qty prefilled with open qty, warehouse from the line → **Post** creates `PurchaseDeliveryNotes` with lines `{BaseType:22, BaseEntry, BaseLine, Quantity, WarehouseCode}`. Shows the new DocNum or SL's error message.
3. *Pick & ship* — same pattern on open Sales Orders: lines with open qty and stock in the line's warehouse; a scan field (keyboard-wedge scanner or typing; only 3 of 15,266 items have barcodes, so in practice it's typing the item code) matches ItemCode or barcode and adds 1 to that line's picked qty; tick-all button. **Post** creates `DeliveryNotes` with `BaseType:17` lines for picked qty > 0.
4. *Stock lookup* — search items by code/name → table per warehouse: in stock, committed, ordered, available (= in stock − committed + ordered).

Shell: UI5 ShellBar with app title, mode badge ("DEMO" / company name) and a **working warehouse** selector (01/02/03/EXT, default 01) that filters Receive and Pick lines and the dashboard; SideNavigation for the 4 screens. Every Post asks for confirmation, naming the company and document.

**Tests.** Vitest on the parts with logic: the payload builders for GRPO/Delivery (base refs, only lines with qty > 0, qty ≤ open qty), the available-qty formula, and the demo adapter's in-memory updates. UI checked by running `pnpm dev` and clicking through demo mode.

**Live mode scope.** It works under `pnpm dev` only (the Vite proxy); it counts as done when the payload tests pass. Not verified: mandatory UDFs, approval procedures, document series, and the negative-stock setting in the real company. The first real post should be made in a test company.

## Left to the builder
Folder structure, routing library choice (or none), component choices within UI5 WCR, fixture trimming,
exact tile layout, theming (default Horizon).

## Builder's calls (to check)
- UI language: Spanish (company and data are Spanish; boss audience).
- Most recent documents captured, with due dates shifted to the demo day; counts come from the fixtures.
- Working-warehouse selector (default 01), plus a confirmation before every post.
- Scan field is a typed item-code/barcode match; no scanner work.
- Live mode = dev proxy only; done = payload tests.
- Dashboard shows counts, not stock value: SL has no per-warehouse stock entity, and summing it would mean reading every item.
