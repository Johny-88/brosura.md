# Business monthly billing

The offer is open until it is explicitly closed. Registration of a business locks its Business rate, including during the 40-day trial. The rate follows the business ID through edits, plan switches and suspension. The three pre-offer businesses also receive the 9,900 bani rate without changing their manual settings or starting new trials. Permanent erasure cascades through private.business_billing. Recreated businesses receive the price available on their new registration date. Existing financial retention rules still apply.

To end the offer, coordinate removal of the campaign in all three languages with a migration changing only the default for new registrations. Use 16,900 bani for the regular rate. Never bulk-update existing prices. Test a registration on each side of the change. No deadline or automatic campaign expiry is configured.

## Bank adapter contract

No money moves in this release. The existing subscription provider event updates plan state, and a credit event tops up the SMS wallet. Neither proves collection of a Business subscription.

1. Use a trusted backend with SQL access. Require a verified, active recurring mandate, cancellation handling and an authorised transition from manual billing. Keep manual overrides and legacy accounts without trial dates ineligible. Never enable automatic collection just because keys were installed.
2. At the trial deadline and subsequent due dates call private.business_standard_quote(business_id). Require eligible=true, the active mandate and a fresh check of account status before submission. Use the returned MDL amount in bani and stable payment_key for provider idempotency. Persist pending attempts in the future bank adapter and reconcile timeouts before retrying. Collect one monthly amount only. The next payment becomes eligible one UTC calendar month after the last successful payment.
3. Verify bank signatures, settled status, mandate, business, amount, currency and payment identity. Call private.record_verified_standard_payment(business_id,provider,payment_id,currency,amount_bani,paid_at) with the unique settlement ID and verified bank time. The routine records the receipt and applicable commission atomically. Replays use the same ID. Do not independently post a second receipt. Reconcile rejected settlements without charging again.
4. Before activation, integrate the provider's scheduler, signed callbacks, failed-payment handling, refunds, cancellation, lifecycle cleanup and Issue Centre alerts. Test end to end in the bank sandbox. Keep all credentials server-side.
