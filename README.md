# World Checklist of Food Plants (WCFP)

A SvelteKit application for exploring and visualizing the World Checklist of Food Plants (WCFP) - an interactive platform for browsing species taxonomy, geographic distribution, and food plant data.

## Features

- World map of the 367 TDWG Level-3 botanical regions, coloured by food plant count, by occurrence status, or by share of each area's flora
- A region's taxa as a family → genus → species tree, with search and filters by life form and use
- The whole checklist as one searchable tree
- A page per species: record, uses, references and distribution map

## Development Setup

### Prerequisites

- Node.js 22.17 or higher
- pnpm 9 (`corepack enable` picks the version pinned in `package.json`)
- For the browser tests: `pnpm exec playwright install chromium`

### Installation

1. Clone the repository:

   ```bash
   git clone <repository-url>
   cd explorer
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Environment variables are optional in development; the defaults work. See
   [Environment Variables](#environment-variables).

4. **Obtain source data files** (required for preprocessing):

   The preprocessing scripts require the following WCFP source data files in the `data/` directory:
   - `data/WCFP.xlsx` - the WCFP taxon table deposited with the paper (26,622 taxa)
   - `data/geo_distr_taxa_ISO_R1.csv` (45 MB) - distribution records with `occurrence_status`
   - `data/TDWG3_count_wcfp_ISO_R1.csv` - the published per-area counts, ISO codes and
     `flora_richness` / `pct_of_flora`
   - `data/wgsrpd-master/` - TDWG Level-3 shapefile (geometry only)

   **Note**: These files are excluded from git due to their size. You need to obtain them separately:
   - From a team shared location
   - From cloud storage
   - From the original data source

   Once you have the data files, place them in the `data/` directory.

5. Build the DuckDB database used by the app runtime:

   ```bash
   pnpm refresh:data
   ```

   This rebuilds `data/wcfp.duckdb` from the `WCFP` sheet in `data/WCFP.xlsx` together with the
   distribution and per-area count CSVs and the TDWG shapefile.

   The build **fails** unless every one of the 367 areas' computed taxon counts equals the figure
   published in the paper. Regions are keyed by TDWG Level-3 code throughout; area names are
   display labels taken from the published dataset, never join keys.

6. `pnpm refresh:data` ends by verifying the result against the published dataset. To run that
   check alone:

   ```bash
   pnpm verify:data
   ```

   It re-reads the source files independently of the database and asserts the figures the
   portal displays — taxon, genus and family totals, per-area counts, occurrence-status tallies,
   and the use flags. A renamed workbook column degrades silently to `false`/`Unknown` rather
   than erroring, so this check is what catches it.

7. Start the development server:

   ```bash
   pnpm dev
   ```

   The application will be available at `http://localhost:5173`

## Available Scripts

- `pnpm dev` - Start the development server
- `pnpm build` - Build for production
- `pnpm preview` - Preview the production build locally
- `pnpm lint` - Prettier and ESLint checks
- `pnpm check` - Svelte and TypeScript type checking
- `pnpm test` - Run the tests once (server tests in Node, component tests in Chromium)
- `pnpm test:unit` - The same tests in watch mode
- `pnpm format` - Format code with Prettier
- `pnpm refresh:data` - Rebuild the database and the region search index, then verify them
- `pnpm build:db` - Rebuild `data/wcfp.duckdb` only
- `pnpm build:geo-aliases` - Rebuild the region search index only
- `pnpm verify:data` - Check the built database against the published dataset
- `pnpm build:full` - `refresh:data`, then `build`

Tests named `*.data.spec.ts` read `data/wcfp.duckdb` and are skipped when it is absent, which is
the case in CI.

## Building for Production

```bash
pnpm build
```

The production build will be output to the `build/` directory as an adapter-node server bundle.

## Deployment

The application runs as a Node server (`node build`) behind a reverse proxy, and reads one DuckDB
file. Code and database are shipped separately, because the database is not in git.

### Code: GitHub Actions

- **CI** ([`ci.yml`](.github/workflows/ci.yml)) runs on every push and pull request: lint, type
  check, tests, build.
  [![CI](https://github.com/rschifan/WCFP/workflows/CI/badge.svg)](https://github.com/rschifan/WCFP/actions/workflows/ci.yml)
- **Deploy** ([`deploy.yml`](.github/workflows/deploy.yml)) runs on a self-hosted runner on the
  web server, after CI has passed for a push to `main` of this repository (or when started by
  hand). It builds, checks that the live database has every column the new code queries, stages
  the release in `/srv/wcfp/releases/`, repoints the `/srv/wcfp/current` symlink, restarts the
  service, and rolls back if the health check fails. No SSH keys or secrets are involved.
  [![Deploy](https://github.com/rschifan/WCFP/workflows/Deploy/badge.svg)](https://github.com/rschifan/WCFP/actions/workflows/deploy.yml)

[`scripts/setup-runner.sh`](scripts/setup-runner.sh) registers that runner; it is run once per
host.

### Database: `scripts/deploy-ssh.sh`

A release that needs a rebuilt database (a new column, corrected data) is shipped from a
maintainer's machine with [`scripts/deploy-ssh.sh`](scripts/deploy-ssh.sh). It uploads the current
commit's build together with `data/wcfp.duckdb`, verifies the checksum and the schema on the
host, swaps both, and rolls both back if the health check fails. Ship the database this way
**before** merging code that depends on it: the Deploy workflow refuses to activate a release
the live database does not satisfy.

### Running it elsewhere

```bash
pnpm build
DATABASE_PATH=/path/to/wcfp.duckdb PORT=3000 ORIGIN=https://example.org node build
```

The server needs `build/`, `package.json`, `pnpm-lock.yaml` and a production install
(`pnpm install --prod`): `duckdb` is a native module and is not bundled.

## Environment Variables

All optional. `.env.example` lists them.

- `DATABASE_PATH` - the DuckDB file to read. Default: `data/wcfp.duckdb` under the working
  directory
- `BASE_PATH` - set at **build** time when the site is served under a sub-path (e.g. `/wcfp`)
- `PORT`, `HOST`, `ORIGIN` - the standard adapter-node settings for the built server

## Project Structure

```
explorer/
├── .github/workflows/      # ci.yml, deploy.yml
├── data/                   # Source files and the built database (not in git); MANIFEST.sha256
├── scripts/                # Database build, verification, deployment
├── src/
│   ├── lib/
│   │   ├── components/     # Map, taxonomy browser, species card, filters
│   │   ├── server/         # DuckDB access, SQL, request parameter parsing
│   │   ├── services/       # Client-side loaders for API data
│   │   └── stores/         # Shared client state
│   └── routes/             # Pages and the /api/v1 endpoints
├── static/                 # Static assets
└── build/                  # Production build output (generated)
```

### API

Read-only JSON under `/api/v1`, consumed by the pages:

- `regions/geojson`, `regions/counts`, `regions/facets` - map geometry and per-region figures
- `regions/[region]/taxonomy/bootstrap|children|query` - one region's tree
- `taxonomy/bootstrap|children|families|query` - the whole checklist's tree
- `species/[wcfpId]`, `distribution` - one record, and where a taxon occurs

## Source Data Files

`pnpm refresh:data` builds the runtime database from four source inputs, which are **not** in
the repository because of their size:

- `data/WCFP.xlsx` - the taxon table, with taxonomy, life form and uses
- `data/geo_distr_taxa_ISO_R1.csv` - distribution records
- `data/TDWG3_count_wcfp_ISO_R1.csv` - published per-area counts and flora richness
- `data/wgsrpd-master/` - TDWG Level-3 shapefile

**To obtain WCFP source data files:**

1. Contact the WCFP project maintainer
2. Check team shared storage
3. Download from the original WCFP data source
4. Place files in the `data/` directory before running `pnpm refresh:data`

**Verifying what you received.** `data/MANIFEST.sha256` records the SHA-256 of every
source input the build consumes. The files themselves are
not in this repository — only their checksums — so provenance is public even though the
data is distributed on request. From the repository root:

```bash
sha256sum -c data/MANIFEST.sha256
```

All four entries must report `OK`. A mismatch means your copy differs from the one the
deployed database was built from, and `pnpm refresh:data` would produce a different
result.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Run the checks CI runs (`pnpm lint && pnpm check && pnpm test`)
5. Commit your changes (`git commit -m 'Add amazing feature'`)
6. Push to the branch (`git push origin feature/amazing-feature`)
7. Open a Pull Request

### Code Quality

- All code must pass linting (`pnpm lint`)
- TypeScript types must be correct (`pnpm check`)
- Tests must pass (`pnpm test`)
- Code should be formatted with Prettier (`pnpm format`)

## Technology Stack

- **Framework**: [SvelteKit](https://kit.svelte.dev/)
- **Language**: TypeScript
- **Styling**: Tailwind CSS 4, Skeleton
- **Maps**: SVG, projected and zoomed with D3 (`d3-geo`, `d3-geo-projection`, `d3-zoom`)
- **Data**: DuckDB, read-only, queried on the server
- **Tests**: Vitest, with Playwright for component tests
- **Package Manager**: pnpm

## License

[Add your license here]

## Support

For issues and questions, please open an issue on GitHub.
