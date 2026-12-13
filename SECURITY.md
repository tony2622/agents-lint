# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately via **GitHub Private Vulnerability Reporting** under this repository's **Security** tab. Do **not** open public issues for unpatched vulnerabilities.

- **Acknowledgment SLA:** Within 48 hours of receipt.
- **Remediation & Disclosure:** We will coordinate a fix and advisory timeline with you prior to public disclosure.

## Scope

`agents-lint` performs read-only static analysis on local files using zero third-party dependencies. Reports covering false-negative bypasses in security rules (`SEC001`–`SEC003`), ReDoS patterns, or unsafe path handling are in scope.
