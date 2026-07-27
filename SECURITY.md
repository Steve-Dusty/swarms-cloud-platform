# Security Policy

## Reporting a vulnerability

Do not open a public issue for a security vulnerability.

Report it privately to **kye@swarms.world** with:

- a description of the issue and its impact
- the affected file, route, or endpoint
- steps to reproduce, or a proof of concept
- any suggested remediation

You should get an acknowledgement within 3 business days and an assessment
with a target fix window within 10 business days.

## Scope

In scope:

- this application (the Next.js cloud platform in this repository)
- its API routes under `app/api/`
- authentication, session handling, and billing flows
- the Supabase and Stripe integrations as configured here

Out of scope:

- the upstream Swarms API at `api.swarms.world` (report those to the same
  address, but they are tracked separately)
- findings that require a compromised device or a self-inflicted action
  by the reporting user
- missing hardening headers with no demonstrated impact
- automated scanner output without a working proof of concept

## Handling of credentials

Never include a live API key, service role key, or session token in a
report. Reference the affected credential by name and last four characters
only. If you believe a credential has been exposed, say so in the report and
we will rotate it before investigating further.

## Disclosure

We ask that you give us a reasonable window to ship a fix before any public
disclosure. We will credit reporters who want to be credited.
