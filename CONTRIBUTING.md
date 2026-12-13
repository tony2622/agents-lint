# Contributing to `agents-lint`

Thanks for helping keep AI coding agent configs reliable and secure!

## Development Setup

`agents-lint` has zero runtime or dev dependencies and requires only Node.js `>=18`.

```bash
npm test
npm run lint:self
```

## Adding a New Rule

1. **Register the rule** in `RULES` inside `src/linter.js` (`AGT00x` for context quality, `SEC00x` for security).
2. **Implement detection** in `lintMarkdown` or `lintMcp`, returning `{ ruleId, severity, file, line, message }`.
3. **Add unit tests** in `test/linter.test.js` covering both a positive match and a clean case.

## Pull Request Checklist

- [ ] Zero third-party dependencies added to `package.json`.
- [ ] New rules include unit tests in `test/linter.test.js` and documentation in `README.md`.
- [ ] `npm test` and `npm run lint:self` pass cleanly.
