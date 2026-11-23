# Local Markdown issue tracker

Store issues and specs under `.scratch/`.

## Files

- Use one `.scratch/<feature-slug>/` directory per feature.
- Store the spec at `.scratch/<feature-slug>/spec.md`.
- Store each issue at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`. Start at `01`.
- Put a `Status:` line near the top of each issue. Use the labels in `triage-labels.md`.
- Add comments at the end of the issue under `## Comments`.

## Publish or fetch an issue

To publish, create the file at the path for that spec or issue. Create the directory if necessary.

To fetch an issue, read the file at the given path. If the user gives an issue number, find the file with that number for the feature.

## Wayfinder

- Store the map at `.scratch/<effort>/map.md`. Use the `Notes`, `Decisions-so-far`, and `Fog` sections.
- Store each ticket at `.scratch/<effort>/issues/<NN>-<slug>.md`. Start at `01`.
- Put the question in the ticket body.
- Use `Type:` with `research`, `prototype`, `grilling`, or `task`.
- Use `Blocked by: NN, NN` to list tickets that must reach `Status: resolved` first.
- Select the lowest-numbered open ticket that is available to claim.
- Set `Status: claimed` and save the ticket before you start work.
- To resolve the ticket, add the answer under `## Answer`. Set `Status: resolved`.
- Add a summary and a link to the ticket under `Decisions-so-far` in the map.
