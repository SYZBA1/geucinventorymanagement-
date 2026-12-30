# Inventory Workflows

## Borrowing and Return

```text
Requester submits
  -> validate item availability and request
  -> resolve active approver
       -> active Inventory Manager
       -> otherwise active Department Head
  -> approved/rejected
  -> if approved: issuer records issue
  -> borrower custody / due date
  -> receiver records return
  -> close request; update condition/location/custody
```

Rules:

- Request records requester, department, items/quantities, purpose and timestamps.
- Approval route is resolved from active organizational assignments.
- Inactive/unassigned Inventory Manager falls back to Department Head.
- Church Administrator is not mandatory.
- Issue and return movements record actors and timestamps.
- Individual assets cannot be issued twice; bulk stock cannot exceed available quantity.
- Rejection/cancellation and return history remain auditable.

## Disposal

```text
Request disposal
  -> management review/approval
  -> approved: disposal transaction
  -> archive item/asset
  -> preserve request, approver, reason, date and responsible person
```

Disposal must not permanently delete records.

## Annual/Periodic Code Audit

```text
Approve code policy
  -> audit inventory codes
  -> generate proposed new code
  -> check uniqueness
  -> approve change
  -> activate new code
  -> preserve old code in history and link to internal ID
```

No code change changes the immutable inventory internal ID.
