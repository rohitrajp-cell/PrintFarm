# PrintFarm

**Can a print shop accept a 154 g order when it has 410 g of matching filament?**

It depends on a single field in the inventory. PrintFarm is a [Knolo](https://github.com/HiveForensics-AI/knolo-core) knowledge pack that lets you ask the same question against two versions of a 3D printing shift. The order, printer availability and earlier reservations stay fixed. Only spool T2 changes from `hold` to `ready`.

| Search for `SHIFTDELTAJ44` | T2 on hold | T2 released |
| --- | --- | --- |
| Can we print both coasters? | **SHORT** | **READY** |
| Largest usable teal PETG spool | T3 with 130 g | T2 with 410 g |
| Allocation | No material reserved | Cedar uses 154 g from T2, leaving 256 g |
| Inspect the decision | [Ledger](evidence/source.json) · [Search result](evidence/J44.hit.json) · [Receipt](evidence/J44.receipt.json) | [Ledger](evidence/released/source.json) · [Search result](evidence/released/J44.hit.json) · [Receipt](evidence/released/J44.receipt.json) |

Both receipts verify. An agent answering the shop's question needs to know **which inventory snapshot applies**. A receipt establishes which record Knolo returned from a particular image. The [planner and tests](printfarm.mjs) check the allocation itself.

## Verify the two saved answers

Use Node.js 22 or 24 and npm. Run these commands from the repository root. Only the install needs network access.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify
npm run verify:released
npm run cite
npm run cite:released
```

The test runner reports 14 named tests. Both verification commands should return `ok: true` and `integrity: record-and-replay`. The `allow` value describes permission to retrieve the record. Read the J44 search result above for the print decision.

| Edition | Image identity | Expected CLI output |
| --- | --- | --- |
| On hold | [Pin](evidence/pin.json) | [Verify](evidence/verify.txt) · [Cite](evidence/cite.json) |
| Released | [Pin](evidence/released/pin.json) | [Verify](evidence/released/verify.txt) · [Cite](evidence/released/cite.json) |

Compare each citation's `byteSha256` and `stateRoot` with the corresponding pin's `sha256` and `stateRoot`. Each receipt belongs with its own image.

## Check the arithmetic

Two 70 g coasters need 140 g plus a 10% allowance, or **154 g**. One ready spool must cover the entire order.

| Teal PETG | Calculation at J44 | Available on the original shift |
| --- | --- | ---: |
| T1 | 400 g less 130 g reserved before the shift and 264 g for the seed trays in J41 | 6 g |
| T2 | A hold excludes all 410 g | 0 g |
| T3 | 180 g less 50 g reserved before the shift | 130 g |

With T2 on hold, the largest eligible spool falls **24 g short**. Releasing T2 leaves 410 − 154 = **256 g** after printing. A separate test cancels J41 while keeping T2 on hold. In that case, T1 supplies the order and has 116 g left.

For an exact fit, look at [J43](evidence/J43.hit.json). Four plant tags require 198 g including the allowance. W2 supplies exactly 198 g in both editions.

## Rebuild and search locally

```sh
npm run rebuild-pack
npm run rebuild:released
```

Each command creates a fresh `printfarm-*` directory, builds a V5 image and mounts it through a local Model Context Protocol (MCP) server. It searches for `SHIFTDELTAJ43` and `SHIFTDELTAJ44`, exports the J44 receipt, verifies it and checks the citation. Fresh runs can produce different receipt IDs.

The last check flips one byte in a temporary image copy. Expect a digest mismatch followed by a message confirming that the negative control passed.

To inspect just the generated records, run `node printfarm.mjs --source-only` or add `--release-t2` for the second edition. The planner tests also run without installing dependencies via `node printfarm.mjs --test`.

## Allocation rules and scope

The planner processes jobs in ledger order and rounds up once per order after adding the allowance. It selects the smallest sufficient free spool of the requested material and color, breaking ties by spool ID. The first ready printer that supports the material gets the job.

A job with no compatible ready printer returns `NO_MACHINE`. If a printer is available but no single eligible spool fits, the result is `SHORT`. Both outcomes leave stock available for later jobs. Printers can serve successive jobs. The model covers material allocation and machine eligibility only.

Each edition contains 15 synthetic records covering five jobs, six spools, three printers and one allocation policy. The demo runs locally without hardware, an API key or a language model.

## License and provenance

[Apache 2.0](LICENSE). The code, documentation and synthetic records were prepared with AI assistance for [Lane 3 of the Knolo Open-Source Challenge](https://github.com/HiveForensics-AI/knolo-core/issues/294#issuecomment-7714837585).
