# SARIF 2.1.0 JSON Schema (test fixture)

- File: `sarif-schema-2.1.0.json`, the OASIS SARIF 2.1.0 schema (errata01, `id`
  `https://docs.oasis-open.org/sarif/sarif/v2.1.0/errata01/os/schemas/sarif-schema-2.1.0.json`).
- Source: https://github.com/oasis-tcs/sarif-spec, path `sarif-2.1/schema/sarif-schema-2.1.0.json`,
  commit `d428b42f8d4770c02cad2978d55b17252462eb2b` (`main` on 2026-12-19).
- SHA-256: `c3b4bb2d6093897483348925aaa73af03b3e3f4bd4ca38cef26dcb4212a2682e` (checked by `tests/scanner/reporters.test.ts`).
- Use: tests only, to prove `opessemper-scan --format sarif` validates (milestone M3 exit criterion). It is not
  shipped in the package.
- Rights: content of the OASIS TC repository is governed by the OASIS IPR Policy (see that repository's
  `LICENSE.md`). The schema is an unmodified copy kept for conformance testing; the copyright stays with OASIS Open.
