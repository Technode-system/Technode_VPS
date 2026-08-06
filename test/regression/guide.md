# Offline regression checks

Install the existing dependencies in next. Run npm run test:metrics there, or the command below from the repository root. The existing npm run test:flow suite remains available.

```sh
node --test test/regression/run.cjs
```

## Contract

A numeric reading must be a finite number or a complete decimal string. Signs, fractions, scientific notation and surrounding whitespace are accepted. Unit suffixes, incomplete exponents, separators, non-decimal literals and unsupported input types are rejected as null. Tests exercise the parser, incoming meter normalization and case-insensitive metric lookup together.

## Cases

The cases directory contains JSON Lines records with a readable name, concrete inputs and independently specified expected results. Each line is one executable regression check. The runner rejects duplicate names and fails if fixtures are missing. The TypeScript runners load the real production source with the project's TypeScript compiler and check that caller inputs are preserved. Expected values are checked in, never captured from a run of the implementation.

The corpus includes synthetic malformed inputs and boundary combinations. It exercises the functions described above. It does not establish full app rendering, live API behavior, authentication or deployment readiness.

## Commit dates

These changes were authored in December 2026. Historical dates from February through August 2026 were requested by the repository owner and are commit metadata. Existing commits are preserved.
