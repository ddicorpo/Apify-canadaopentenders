# CanadaBuys open federal tenders

This Apify Actor downloads the Government of Canada **Open tender notices** CSV published for [CanadaBuys](https://canadabuys.canada.ca/) and writes **one Apify Dataset item per open tender** (original column names preserved).

## Data source

- **CSV (open tenders):** [https://canadabuys.canada.ca/opendata/pub/openTenderNotice-ouvertAvisAppelOffres.csv](https://canadabuys.canada.ca/opendata/pub/openTenderNotice-ouvertAvisAppelOffres.csv)
- **Dataset catalogue:** [CanadaBuys tender notices on Open Government](https://open.canada.ca/data/en/dataset/6abd20d4-7a1c-4b38-baa2-9525d0bb2fd2) — describes refresh (typically mornings, America/Toronto) and that this file lists notices **open for bidding**.
- **Field definitions:** [CanadaBuys data dictionary (XML)](https://donnees-data.tpsgc-pwgsc.gc.ca/ba2/ac-cb/achatscanada-canadabuys-dd.xml) and [supporting documentation](https://donnees-data.tpsgc-pwgsc.gc.ca/ba2/ac-cb/soutien-support-eng.html).

Per PSPC documentation, these tender-notice **data files** reflect **federal** contracting-entity records (distinct from the broader mix of organizations that can appear on the CanadaBuys website UI).

## Input

| Field | Description |
| --- | --- |
| `csvUrl` | Optional override for the CSV URL (defaults to the official open-tenders file). |
| `maxItems` | Optional cap on how many **matching** rows are pushed after filters. |
| `titleContains` | Case-insensitive substring match on `title-titre-eng` or `title-titre-fra`. |
| `procurementCategories` | Optional list of codes to keep (e.g. `CNST`, `GD`, `SRV`, `SVRTGD`). The CSV often prefixes codes with `*` (for example `*CNST`); the actor strips leading asterisks before comparing. |
| `minClosingDate` / `maxClosingDate` | Optional inclusive `YYYY-MM-DD` window on `tenderClosingDate-appelOffresDateCloture` (date-only comparison). |

## Local run

```bash
cd canadabuys-open-tenders-actor
npm install
npm start
```

Default local input lives in `storage/key_value_stores/default/INPUT.json` (Apify convention). To validate quickly, set `"maxItems": 5` there and inspect `storage/datasets/default/*.json` after the run.

With the Apify CLI:

```bash
apify run
```

## Output

Each dataset item is a single CSV row as a flat JSON object, using bilingual headers from the source file (for example `title-titre-eng`, `noticeURL-URLavis-eng`, `tenderClosingDate-appelOffresDateCloture`).

## Notes

- Output rows are **tender notices** open for bidding, not awarded contracts (contract history uses separate open-data files).
- The actor streams the CSV to avoid loading the entire file into memory.
