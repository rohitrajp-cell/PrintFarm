# PrintFarm

A [Knolo](https://github.com/HiveForensics-AI/knolo-core) knowledge pack for a fictional 3D printing shift.

**Can we print two teal coasters with the stock we have?** The inventory lists a spool with 410 g of teal PETG. The order needs just 154 g. It looks easy to say yes until you read the hold record and check what the earlier jobs reserved.

PrintFarm lets you follow that decision from the [original ledger](evidence/source.json) to the [search result](evidence/J44.hit.json) and [portable receipt](evidence/J44.receipt.json). All 15 records are synthetic. You can run the example without a printer, an API key or a model.

## Try it in a minute

Use Node.js 22 and npm. From the repository root, run

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify
npm run cite
```

Only the install needs network access. The tests check the allocation rules. The other commands use the image and receipt already in [`evidence/`](evidence/), so you can verify the submitted result without rebuilding anything.

| Command | What to look for |
| --- | --- |
| `npm test` | `14 named tests pass` |
| `npm run verify` | `ok: true`, `integrity: record-and-replay`, `decision: allow` |
| `npm run cite` | The bundle digest and image pin match [cite.json](evidence/cite.json) |

The receipt verifies which record Knolo returned from the pinned image. The arithmetic is a separate question. You can check it below or rerun the [planner and tests](printfarm.mjs).

## Why J44 waits

Two coasters at 70 g each, plus a 10% allowance, need **154 g**. Each job must fit on one ready spool of the right material and color.

| Teal PETG spool | What happened | Available to J44 |
| --- | --- | ---: |
| T1 | Of 400 g, 130 g was already reserved. The seed trays in J41 took another 264 g. | 6 g |
| T2 | The entire 410 g spool is on hold. | 0 g |
| T3 | Of 180 g, 50 g was already reserved. | 130 g |

There are two independent ways to change the outcome. Release T2 and the coasters leave 256 g on it. Cancel J41 instead and T1 can take the order with 116 g left. The tests cover both alternatives.

For a useful comparison, [J43](evidence/J43.hit.json) needs exactly 198 g of white PLA. W2 has 198 g free. That order goes ahead with nothing left over.

## Replay the same order before and after releasing T2

The two saved editions differ in one input: spool T2 moves from hold to ready. Both searches use `SHIFTDELTAJ44`. The earlier seed-tray reservation still applies in both.

| Shift ledger | J44 result | Retrieved record | Portable receipt |
| --- | --- | --- | --- |
| Original hold | SHORT; T1 has 6 g and T3 has 130 g | [Baseline hit](evidence/J44.hit.json) | [Baseline receipt](evidence/J44.receipt.json) |
| T2 released | READY on Cedar; T2 supplies 154 g and has 256 g left | [Released hit](evidence/released/J44.hit.json) | [Released receipt](evidence/released/J44.receipt.json) |

Run `npm run verify` and `npm run verify:released` to check each saved receipt against its own image. Use `npm run cite` and `npm run cite:released` for the corresponding pins. The [released ledger](evidence/released/source.json) includes the inputs and resulting allocations. To rebuild that edition and run both MCP searches from scratch, use `npm run rebuild:released`.

## Rebuild and search the pack

```sh
npm run rebuild-pack
```

The script writes to a new `printfarm-*` directory and leaves the checked-in evidence untouched. It builds a V5 image, mounts it through a local MCP server and runs two searches.

| Query | Expected first result |
| --- | --- |
| `SHIFTDELTAJ43` | `READY` · W2 supplies the plant tags |
| `SHIFTDELTAJ44` | `SHORT` · the coasters wait |

The script exports the J44 receipt, verifies it, and checks its citation against the image and bundle digests. Finally, it flips one byte in a **temporary copy** of the image. A digest mismatch at that step is expected. Look for the final message confirming that the negative control passed.

Keep the image and receipt from each run together. A new run can have a different receipt ID. To inspect just the generated records, run `node printfarm.mjs --source-only`.

## How the planner chooses

Jobs run in ledger order. The planner rounds the total including the allowance up to a whole gram once per order, then picks the smallest eligible spool that fits, breaking ties by spool ID. It selects the first compatible machine off hold. A job that cannot run reserves nothing. Machines can serve successive jobs, so the example answers material availability and machine eligibility. It does not estimate print time.

## License and provenance

[Apache 2.0](LICENSE). The code, documentation and fictional data were prepared with AI assistance for [Knolo’s open-source challenge, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294).
