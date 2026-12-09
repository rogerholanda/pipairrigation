# Architecture rules

- Keep Cloud account session state in a shared auth provider; all account controls must reflect the same session.
- Keep account and password recovery pages public and calculators available without signing in; authentication adds account access without changing existing calculator permissions.
- Use the managed Cloud OAuth helper for Google and Lovable sign-in; it handles preview sessions and provider redirects.
- Store editable display names in owner-scoped profiles created by an Auth lifecycle trigger; account permissions must never come from editable profile fields.