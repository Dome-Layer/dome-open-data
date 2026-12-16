# Data sources and attribution

This repository has three kinds of material, with different owners and terms.

1. **The code** belongs to Francesco Prodomo. See [LICENSE](./LICENSE): all rights reserved.
2. **The statistics** belong to the publishers below, or are in the public domain. Their terms apply,
   not ours, and nothing in our licence limits what those terms allow.
3. **What DOME writes about the statistics** (the insight texts, the source registry and the
   documentation) belongs to Francesco Prodomo and is covered by [LICENSE](./LICENSE). The figures
   inside it are still the publishers' figures.

None of the publishers endorses DOME or has reviewed this project.

## Statistics stored in this repository

The full collection is in a private store. Only these small samples are kept here, for tests:

| Files | Publisher and dataset | Terms | Changes made |
|---|---|---|---|
| `tests/fixtures/store/` (`ecb__fx`, `ecb__policy_rates` and their catalogue entries) | European Central Bank, ECB Data Portal | [ESCB reuse policy](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html): free reuse if the source is quoted and the statistics are not modified | Values as published. Cut to recent years (exchange rates) and converted to Parquet |
| `tests/fixtures/store/` (`worldbank__pinksheet` and its catalogue entry) | World Bank, Commodity Price Data (The Pink Sheet) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with the [World Bank's additional terms](https://datacatalog.worldbank.org/public-licenses#cc-by) | Values as published. Cut to 1990 onward and converted to Parquet |
| `tests/fixtures/alfred/` | U.S. Bureau of Economic Analysis, real GDP, retrieved from ALFRED, Federal Reserve Bank of St. Louis | [BEA: public domain](https://www.bea.gov/help/faq/147). The [FRED Services terms](https://fred.stlouisfed.org/legal/) apply to the ALFRED service | Values as published. Cut to a few quarters |
| `web/src/fixtures/dashboard.sample.json` | The ECB, World Bank and BEA data above, and industrial production from the Federal Reserve Board ([public domain](https://www.federalreserve.gov/disclaimer.htm)), also retrieved from ALFRED | As above, per source | Includes figures DOME calculated (changes, growth rates, month-end levels) and texts DOME wrote |
| `crosswalk/` | Country and area codes from the UN World Population Prospects 2024 ([CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/)), the World Bank country list (CC BY 4.0) and the codes used by the [International Monetary Fund](https://www.imf.org/en/about/copyright-and-terms) | As linked | Combined into one table, with hand-made additions |

## Statistics collected by the pipeline

[`sources.yaml`](./sources.yaml) names every source, the licence recorded for it and the attribution
to show. Those entries are notes made by hand. The publisher's own terms always decide, and a dataset
can contain series that belong to someone else and carry other terms.

Please get the statistics from the publishers, not from here.
