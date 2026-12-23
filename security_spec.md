# Cafe Corosuel Security Specification

## 1. Data Invariants
1. **Menu & Store Settings Integrity**: Only verified admins (bootstrapped owner email `khizarmoeed03111@gmail.com` with `email_verified == true`, or UID present in `/admins/{uid}`) may create, update, or delete documents in `/menuItems/{itemId}` or `/cafeSettings/{settingId}`. Public visitors may read `/menuItems` and `/cafeSettings/store`.
2. **Identity Integrity on Orders**: Every order created in `/orders/{orderId}` requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.resource.data.customerId == request.auth.uid`.
3. **PII Isolation on Orders**: Orders contain `customerPhone` and `deliveryAddress`. Both `get` and `list` on `/orders/{orderId}` are restricted strictly to `isAdmin() || resource.data.customerId == request.auth.uid`.
4. **Initial Status & Pricing Sanity**: Newly created orders must start with `status == 'pending'`, match `orderNumber` regex `^CC-[0-9]{4,6}$`, have `subtotal >= 0.5 && subtotal <= 500`, `deliveryFee >= 0 && deliveryFee <= 20`, and `total` bounded between `subtotal` and `subtotal + deliveryFee + 0.02`.
5. **Bounded Line Items**: `items` must be a non-empty list with `items.size() <= 15` and `items[0] is map` to prevent unbounded document bloat.
6. **Immutability & Terminal State Locking**: `customerId`, `orderNumber`, and `createdAt` cannot change after creation. Non-admin customers may only transition their own order from `pending` to `cancelled` (updating only `['status', 'updatedAt']`). Orders in terminal states (`completed` or `cancelled`) cannot be modified by non-admins.
7. **Admin Role Collection**: `/admins/{adminUid}` denies all client writes to prevent self-assigned privilege escalation.
8. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Spoofed Customer ID**: Signed-in user `alice` creates order with `customerId: "bob"`. -> `PERMISSION_DENIED`
2. **Unverified Email Admin Spoof**: Attacker signs in with `email: "khizarmoeed03111@gmail.com"`, `email_verified: false` to update `/menuItems/carousel-latte`. -> `PERMISSION_DENIED`
3. **Shadow Field Injection**: Customer creates order with extra ghost field `isPaid: true` or `role: "admin"`. -> `PERMISSION_DENIED`
4. **Status Shortcut on Create**: Customer creates order directly with `status: "completed"`. -> `PERMISSION_DENIED`
5. **Cross-User Order Read (PII Leak)**: Signed-in user `alice` runs `get` on `bob`'s order containing phone and street address. -> `PERMISSION_DENIED`
6. **Blanket Order List Scraping**: Signed-in non-admin runs unfiltered `list` on `/orders`. -> `PERMISSION_DENIED`
7. **Invalid Document ID Poisoning**: Attacker writes to `/orders/` with a 300-character or punctuation-filled document ID. -> `PERMISSION_DENIED`
8. **Forged Timestamp**: Customer creates order with backdated `createdAt` instead of server `request.time`. -> `PERMISSION_DENIED`
9. **Post-Completion Tampering**: Customer attempts to cancel an order whose current status is `preparing` or `completed`. -> `PERMISSION_DENIED`
10. **Value Poisoning on Status Update**: Customer updates `status` to `"free_coffee"` or a 1MB string. -> `PERMISSION_DENIED`
11. **Unbounded Items Array**: Attacker submits an order with 500 items inside `items` array. -> `PERMISSION_DENIED`
12. **Self-Assigned Admin Record**: Signed-in customer writes `/admins/{ownUid}` to grant themselves owner access. -> `PERMISSION_DENIED`
