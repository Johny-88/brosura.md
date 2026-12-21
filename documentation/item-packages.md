# Quantity packages

The business owns published packages through public.items.business_id and draft changes through public.brosura_workspace_drafts.business_id. The regular unit price remains the comparison price. Package rows store quantity and total in MDL, with an optional external HTTPS link. Savings are derived. A single optional UTC deadline applies to all rows. An expired configuration remains editable and must be turned off before adding an individual promotion.

Existing access, suspension, restoration, publication, review and deletion rules apply to the parent records. Permanent deletion cascades with the parent records. There are no retention exceptions, new identities, storage objects, queues, subscriptions, provider records or cleanup jobs. Existing backups follow the parent records' retention policy. The lifecycle suite checks scoped deletion and preservation of another business during cleanup retries.

Links redirect visitors to merchant websites. The brochure does not collect payments or monitor those websites. Expiry is display logic, not checkout enforcement. Merchants should also configure expiry with their payment provider. There is no new provider integration or Issue Centre event source. Ordinary validation errors stay in the editor.

Apply the item_packages migration before deploying the client. The migration checks installed workspace function fragments and aborts if they differ.

The `item_package_procedures` migration adds `procedure` as a package unit. Apply it before releasing the new unit in the editor; existing packages and deadlines are unchanged.
