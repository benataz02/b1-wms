# Almacén B1 — demo WMS for SAP Business One

React + Vite + UI5 Web Components for React. Four screens: Panel (dashboard), Recepción (purchase order → goods receipt),
Picking y envío (sales order → delivery), Stock.

## Run the demo (offline)

```bash
pnpm i
pnpm dev        # http://localhost:5173
```

Demo mode is the default. It uses `src/demo/fixtures.json`, a read-only snapshot of 20 open purchase orders, 20 open
sales orders and their items. Due dates are moved relative to today so some are overdue and some are due today. Posting
only changes in-memory state (document numbers start at 900001); reload the page to reset.

## Live mode (Service Layer)

Create `.env` from `.env.example`:

```
VITE_MODE=live
SL_URL=https://your-sl-host:50000
```

Then run `pnpm dev`. The Vite dev server proxies `/b1s` to `SL_URL` (self-signed certificate accepted), so the
B1SESSION cookie works without CORS. Live mode only works under `pnpm dev`: a static build needs a reverse proxy doing
the same.

> **Warning:** make the first live post in a **test company**. Not checked against the real company: mandatory UDFs,
> approval procedures (which could turn a post into a draft), document series, and the negative-stock setting.

## Scripts

- `pnpm test`: unit tests (domain logic, demo adapter, Service Layer client)
- `pnpm lint`, `pnpm build`

## Not included

Bins, batches/serials, transfers, printing, roles, camera scanning. The scan field matches the item code or barcode
typed or sent by a keyboard-wedge scanner.
