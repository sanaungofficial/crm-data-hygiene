# Clearpath Careers CRM data hygiene

Pulls HubSpot contacts and companies, normalizes names, emails, phone numbers, domains, job titles, and locations, and finds duplicate records. Each candidate pair gets a confidence score from deterministic rules and from fuzzy comparison of name, email, and domain. The tool proposes merges in a dry-run by default. Apply mode sends the survivor update and the merge to HubSpot. Every proposed or applied change is written to a JSON Lines audit log and a CSV summary.

## Run

Node.js 22 or newer. A HubSpot private app token is required for live pulls and for apply mode. Read scopes: `crm.objects.contacts.read`, `crm.objects.companies.read`. Apply mode also needs `crm.objects.contacts.write` and `crm.objects.companies.write`.

```bash
npm install
export HUBSPOT_ACCESS_TOKEN="your-private-app-token"

# Dry-run against a live portal. Writes an audit log and does not merge.
npm run crm-hygiene -- run --source hubspot

# Dry-run against JSON files named in crm-hygiene.config.json.
npm run crm-hygiene -- run --source files

# Send survivor updates and merges to HubSpot.
npm run crm-hygiene -- run --source hubspot --apply

# Measure precision and recall on the labeled dataset. This does not call HubSpot.
npm run evaluate
```

`npm run build` compiles the CLI to `dist/cli.js` (`node dist/cli.js <command>`).

Commands:

| Command | What it does |
| --- | --- |
| `run` | Normalize, find duplicates, and propose or apply merges. `--source files` (default) or `--source hubspot`. |
| `pull` | Save HubSpot contacts and companies as JSON. |
| `normalize` | Write normalized records and a log of field corrections. |
| `dedupe` | Find duplicate pairs and write the dry-run audit log. |
| `merge` | Same path as `run` for files already on disk. |
| `evaluate` | Score the labeled dataset and print precision and recall. |

Dry-run is the default. `--apply` is the switch that writes to HubSpot. `evaluate` stays in dry-run.

## Architecture

```mermaid
flowchart TD
  cli[CLI]
  config[Config and HUBSPOT_ACCESS_TOKEN]
  hubspot[HubSpot CRM API]
  files[JSON contact and company files]
  dataset[Labeled dataset]
  norm[Field normalization]
  blocks[Block index]
  rules[Deterministic rules]
  fuzzy[Fuzzy name, email, and domain]
  score[Confidence score]
  clusters[Merge clusters]
  mode{Mode}
  audit[Audit log JSONL and CSV]
  metrics[Precision and recall]

  cli --> config
  cli --> hubspot
  cli --> files
  cli --> dataset
  hubspot --> norm
  files --> norm
  dataset --> norm
  norm --> blocks
  blocks --> rules
  blocks --> fuzzy
  rules --> score
  fuzzy --> score
  score --> clusters
  clusters --> mode
  mode -->|dry-run default| audit
  mode -->|apply| hubspot
  hubspot --> audit
  score --> metrics
```

Records are compared when they share an email key, an E.164 phone, a name block, a company domain, or a company domain one character apart. Exact keys are indexed directly, so a matching email is paired even when the names differ.

## Measured results

`npm run evaluate` reads `fixtures/labeled-dataset.json` and scores duplicate detection at the shipped threshold of 0.85. A predicted pair is two records whose confidence is at least that threshold. Precision is true positives divided by predicted pairs. Recall is true positives divided by labeled pairs. The lines below are the command output for this revision:

```text
labeled_dataset contacts=23 companies=14 threshold=0.85
contacts precision=1.0000 recall=1.0000 tp=8 fp=0 fn=0 labeled=8 predicted=8
companies precision=1.0000 recall=1.0000 tp=4 fp=0 fn=0 labeled=4 predicted=4
overall precision=1.0000 recall=1.0000 tp=12 fp=0 fn=0 labeled=12 predicted=12
```

| Group | Labeled pairs | Predicted pairs | TP | FP | FN | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Contacts | 8 | 8 | 8 | 0 | 0 | 1.0000 | 1.0000 |
| Companies | 4 | 4 | 4 | 0 | 0 | 1.0000 | 1.0000 |
| Overall | 12 | 12 | 12 | 0 | 0 | 1.0000 | 1.0000 |

The labeled dataset has 23 contact records and 14 company records. Eight contact pairs and four company pairs are marked as the same person or the same company. Other records stay separate, including people who share an employer, close names, and close domains. Re-run `npm run evaluate` to reproduce the figures. The unit test `publishes the precision and recall produced for the labeled dataset` checks that this section still matches a fresh run.

Apply mode sends HubSpot merges for the record ids in the input. Keep the labeled dataset on `evaluate`; those ids are not HubSpot object ids.

## Normalization

| Field | Result |
| --- | --- |
| Names | Trimmed, honorifics removed, title case, particles kept lower case, `Mc` and apostrophes formatted. A short given-name list expands unambiguous nicknames on the match key only. |
| Emails | Lowercased. The match key strips `+` tags and folds Gmail dots and `googlemail.com`. |
| Phones | E.164. The record's country is the parsing region when it is known; otherwise `normalization.defaultCountry` is used. |
| Domains | Scheme, `www`, port, and path removed. Free-mail domains are not treated as company domains. |
| Job titles | Abbreviations such as `VP` and `Sr.` expanded, then title case. |
| State and country | Known countries become ISO 3166-1 alpha-2. US, Canadian, and Australian regions become their postal codes. An unrecognized country is title-cased and left without a code. |

## Duplicate rules

Contact confidence:

- Exact email match key: **0.99** (`exact_email`)
- Same E.164 number and name similarity at least 0.88: **0.95** (`exact_phone`)
- Exact normalized name and exact company domain: **0.93** (`exact_name_and_domain`)
- Otherwise a weighted score, name 0.45, email 0.40, domain 0.15, only when the name is at least 0.92 and the email is at least 0.80, or the name is at least 0.92, the domain is at least 0.80, and the email is at least 0.50

A similar name alone stays below the default threshold of **0.85**.

Company confidence:

- Exact domain: **0.97** (`exact_domain`)
- Exact normalized name and a one-character domain edit: **0.92** (`exact_name_near_domain`)
- Same E.164 number and name similarity at least 0.92: **0.94** (`exact_phone`)

Pairs at or above the threshold are clustered. The survivor is the record with the most populated normalized fields, then the latest `updatedAt`, then the lowest id. A filled survivor field is kept. An empty survivor field takes the duplicate's normalized value.

## Audit log

Each run writes `<audit-dir>/<run-id>.jsonl` and `<audit-dir>/<run-id>.csv`. The CSV columns are `run_id`, `timestamp`, `action`, `mode`, `object_type`, `status`, `record_id`, `survivor_id`, `duplicate_id`, `confidence`, `reasons`, `changes`, and `message`.

| Action | Meaning |
| --- | --- |
| `normalize` | Field correction calculated for a record outside a merge cluster. Status `recorded`. |
| `properties_proposed` / `properties_applied` / `properties_failed` | Survivor property patch. |
| `merge_proposed` / `merge_applied` / `merge_failed` | One duplicate merged into the survivor. |

In apply mode the survivor is patched first (`PATCH /crm/v3/objects/{contacts\|companies}/{id}`), then each duplicate is merged (`POST /crm/v3/objects/{contacts\|companies}/merge`) with `primaryObjectId` set to the survivor. A failed survivor update skips the merges for that cluster and records `merge_failed`.

## Configuration

`crm-hygiene.config.json`:

| Key | Role |
| --- | --- |
| `hubspot.accessTokenEnv` | Environment variable that holds the private app token. Default `HUBSPOT_ACCESS_TOKEN`. |
| `hubspot.baseUrl` | API host. Default `https://api.hubapi.com`. |
| `hubspot.pageSize` | Page size from 1 to 100. |
| `hubspot.maxPages` | Stop after this many pages per object type. |
| `normalization.defaultCountry` | Two-letter region used when a record has no recognized country. |
| `dedupe.threshold` | Minimum confidence for a pair. `evaluate` uses the config file in the working directory when one is present. |
| `audit.directory` | Directory for the JSONL and CSV logs. |
| `paths.contacts` / `paths.companies` | JSON inputs for `--source files`. |

`--config`, `--audit-dir`, `--contacts`, `--companies`, `--out`, `--out-dir`, and `--dataset` override those paths for one run.

## Development

```bash
npm run lint
npm run typecheck
npm test
npm run evaluate
```

GitHub Actions runs those four checks on pushes to `main` and on pull requests.
