# Remaining Questions Requiring Management Confirmation

## Authentication

1. Which providers should launch: Google, Microsoft, or both?
2. Which Google/Microsoft tenant/domain(s) are approved?
3. Is controlled provisioning or invitation required for an external identity's first login?

## Organizational Approval

4. What is the authoritative source of active Inventory Manager/Department Head assignments?
5. How is an Inventory Manager position considered inactive (vacant, end date, disabled assignment)?
6. For departments with no Department Head, what fallback is approved?

## Inventory Classification/Codes

7. Approve recommended explicit tracking types (`INDIVIDUAL_ASSET`, `QUANTITY_STOCK`) and Excel legacy 1/2 mapping.
8. Approve code format `GEUC-{DEPT}-{CATEGORY}-{SEQUENCE}-{YEAR}` or request revision.
9. Should sequence reset annually or remain globally increasing?
10. Which duplicate/range legacy codes represent separate records versus ranges or data errors?

## Quantity

11. For migrated pair/set/package rows, are package counts or member/piece counts authoritative?
12. Which units require pieces-per-package; should these values be manually confirmed?

## Localization

13. Initial Amharic scope: full UI, inventory names, or both?
14. Preferred Ethiopian calendar conversion library/vendor is an implementation decision to be validated.
15. Which historical uncertain Excel dates require manual verification before import?

## Operations

16. Low-stock alert recipients and channel (in-app/email/SMS).
17. Disposal approver role/name and required evidence.
18. Cloud provider/account, monthly budget and managed-service preference.
19. Backup retention period and required recovery objective.
20. ETB value precision and whether values require approver confirmation.

These items should be answered before their affected implementation decisions are finalized.
