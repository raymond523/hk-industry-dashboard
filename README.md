# Hong Kong Industry Revenue & Profit Prospect Dashboard

Static web dashboard presenting revenue, cost, profitability, customer-base, and credit-risk indicators across **12 Hong Kong industries**, driven entirely by precomputed JSON snapshots under `data/`.

## Architecture
- **Static-only front end:** Plain HTML, CSS, JavaScript, and ECharts hosted on GitHub Pages. No backend server, no database, and no API keys in this repository.
- **Data-driven industry filtering:** Each industry page renders only modules with relevance 2 (secondary) or 3 (headline) from `data/registry.json`, with background indicators (relevance 1) hidden behind a toggle.
- **12 independent industries:** Financial services; Insurance; Import/export & wholesale; Retail & consumer goods; Tourism & hotels; Food & Beverage; Transport/logistics/aviation/shipping; Real estate & construction; Professional & business services; ICT & digital; Manufacturing & industrial; Healthcare, education & personal services. Where an official source publishes only a combined series (e.g. *Financing and insurance* or *Accommodation and food services*), it is explicitly badged **`combined`**.

## Scoring Methodology
Each industry publishes three 0–100 scores comparing the industry **against its own previous 5-year history** (minimum 3 years required):
1. **Revenue Prospect Score** — demand, receipts, customer base/spending, and leading SME diffusion signals.
2. **Profit Prospect Score** — pricing/receipts vs wages, rents, and input costs (negative-sign cost components are flipped: `100 - percentile`).
3. **Risk / Debt Score** — sector bank lending, HIBOR vs 5-year mean, SME credit tightness, and delinquency (**higher = more risk**).

Weights follow relevance (3 headline, 2 secondary), with social/search capped at 15% of Revenue and any single component capped at 35% of any score. Scores below 50% active weight coverage are suppressed as *Insufficient current data*.

## Data Sources & Attribution
All official data are sourced from Hong Kong Special Administrative Region open data portals:
- **Census and Statistics Department (C&SD)** Table API (`https://www.censtatd.gov.hk/en/API.html`)
- **Hong Kong Monetary Authority (HKMA)** Open API (`https://apidocs.hkma.gov.hk/`)
- **Immigration Department**, **Rating and Valuation Department (RVD)**, **Companies Registry**, and **HKTB / CSTB** via **DATA.GOV.HK** (`https://data.gov.hk/`)
- **Insurance Authority** provisional statistics (`https://www.ia.org.hk/`)

## Update Cadence & Limitations
- **Snapshot updates:** Data snapshots are generated locally on a scheduled cadence and published only when underlying data change. The header displays the exact `Data updated` timestamp (HKT) from `data/manifest.json`; if the update machine is offline, the site continues serving the last validated snapshot honestly.
- **Official data lag:** Monthly series typically lag by ~1 month; quarterly and annual series lag further. Every card shows its reference period and freshness badge.
- **Corporate debt proxy:** Hong Kong open data does not publish whole-industry private corporate debt; HKMA bank loans by economic sector, HIBOR, and SME credit access are used as labelled proxies.
- **Event annotations:** Policy and shock markers (`data/events.json`) provide historical context only, do not prove causation, and never adjust scores.
