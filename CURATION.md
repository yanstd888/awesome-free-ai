# Curation policy

This list is only useful if people can trust it. These rules decide what gets in, how it is described, and when it leaves.

## What gets listed

A service is listed when **all** of these are true:

1. **Something is free without paying.** A renewing free tier, recurring free credits, a one-time trial or signup credit, or open-source software you can run yourself. A free trial that requires cancelling a paid plan does not count.
2. **The offer is official.** It comes from the company that runs the model or product, or from an established platform that hosts models it has the right to serve.
3. **The terms are public.** The free limits, or the fact that a free plan exists, can be read on the provider's own site.
4. **It works today.** A maintainer has opened it and confirmed the free offer within the last 60 days.

## What does not get listed

- Resellers or "free proxies" for proprietary models (for example free GPT or Claude through a third-party key pool) unless the model owner permits it in writing.
- Reverse-engineered web sessions, cookie lanes, account-sharing or anything that breaks the provider's terms.
- Services that require a referral code, an app install unrelated to AI, or a payment to unlock the "free" tier.
- Pages that exist mainly to sell something else (a "free" generator that only shows a paywall).

Leads that fail these checks, or are still unclear, go to `data/_review-queue.yaml` with the reason. Nothing in the queue is published.

## How entries are written

- **`summary`** is one plain sentence: what is free. No "best", "unlimited", "amazing" or rankings.
- **`limits`** holds the numbers, copied from the provider's own page and linked in `evidence` (with a short `quote` when possible). If the provider publishes no number, `limits` is `null`. We never estimate.
- **Unknown is `null`.** `credit_card: null` means "not stated", not "no".
- **`tos: caution`** when free-tier data may be used for training, the terms are unclear, or the provider says access can end without notice. The reason goes in `data_use` or `notes`.
- **Sorting is neutral:** verified entries first, then alphabetical. Nobody, including the maintainers, gets a better position.

## Status

| Status | Set by | Meaning |
| --- | --- | --- |
| `unverified` | contributor | Added, not yet checked by a maintainer. Shown with ⚪. |
| `active` | maintainer | Free terms confirmed on the provider's own page on `last_verified`. Shown with 🟢. |
| `changed` | maintainer | Terms changed in the last 14 days; `status_since` holds the date. Shown with 🟡. Set back to `active` after 14 days. |
| `dead` | maintainer | No longer free. Removed from the tables and listed in `data/_graveyard.yaml`. |

The bot never edits `status`. It shows 🔴 when a service fails three daily checks in a row and opens an issue; a person decides what happens next. An `active` entry whose `last_verified` is older than 60 days is shown as ⚪ until someone checks it again.

## Affiliation

The maintainers also run [9RouterX](https://github.com/yanstd888/9routerx) and [SuperToken](https://supertoken.id). Their entries have `affiliation: maintainer`, are marked ⭐ everywhere, follow every rule above, and are sorted like any other entry. Competing gateways are listed on equal terms. Paid placements, if any, use `affiliation: sponsor`, appear only in the Sponsor section and are labelled.

## Verification checklist (maintainers)

1. Open the provider's pricing, limits or plan page in a private window.
2. Confirm the free offer and copy the limits word for word into `limits` (shortened if needed) and `evidence[].quote`.
3. Check card, phone and region requirements on the signup flow if the page does not say.
4. Set `status: active`, `last_verified: <today>`, `evidence[].checked: <today>`.
5. For API providers, run one request with a free key if you can and confirm the base URL.
