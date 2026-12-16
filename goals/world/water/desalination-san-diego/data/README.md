# Reports and measurements

`../report-integration.js` reads these files and matches each row to a component or flow by its id in `../process-flow.js`.

| File | Columns |
|---|---|
| `reports.csv` | `title`, `date`, `components` (ids, with spaces between), `url` |
| `stations.csv` | `name`, `lat`, `lon` (blank when the permit gives none), `components`, `about` |
| `measurements.csv` | `component` or `station`, then `parameter`, `value`, `unit`, `date` (YYYY-MM-DD, or only as much as the source gives; a period's end), `source` |

`measurements.csv` has the few readings that the Tentative Order summarizes. Add only published values, and name the report each came from. The panel shows them for that component or station.

For a live or hosted source, call `DesalinationWorld.reports.addSource(async (id) => rows)`, where `id` is a component's, a flow's or a station's, and rows have the same columns.
