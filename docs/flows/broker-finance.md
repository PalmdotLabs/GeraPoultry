# Ingredient pricing, broker accounts and payment remarks

**C-12 · 25 December 2026.** The owner approved the [written change request](https://chatgpt.com/space/page_76ee20c58e98819197fc70e97dd7024c) for local implementation on web, Android and iOS. It adds broker accounts and extends finance entry, statements, PDFs and reviewed corrections for these transactions to the mobile app. Commercial terms, delivery dates and recorded payment status are unchanged.

## Where to work

| Task                                                              | Web dashboard                                 | Android and iOS                                           |
| ----------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| Create or rename a broker, view the statement or record a payment | Finance → Brokers                             | Work → Finance and reports → Brokers and payments         |
| Receive stock                                                     | Purchases → Ingredients → Receive ingredients | Work → Purchases → Buy ingredients                        |
| Record an egg or feed receipt                                     | Finance → Receivables → Record payment        | Work → Sales and payments → Record payment                |
| Find a settled receipt                                            | Reporting → Sales and payments                | Work → Finance and reports → Sales and payment history    |
| Review material and brokerage amounts                             | Purchases → Ingredients                       | Work → Finance and reports → Ingredient purchase report   |
| Review or reverse a posting                                       | Corrections                                   | Work → Finance and reports → Review financial corrections |

Enter **Remarks** on the individual payment. Up to 500 characters are optional. The note stays with the payment in history and PDFs. Customer payments remain tied to the selected sale and cannot exceed its unpaid amount. On mobile choose **All customers** to also open or share the receivables PDF. A report covers all pages of the selected period. Copies shared outside the app are under the recipient’s control.

## Receive ingredients

1. Choose the supplier, ingredient, date and weight in kg. Enter **one** price, either the total owed to the supplier for the material or the rate per kg. Changing the price view keeps the original input. At 250 kg, ₹4,251 displays as ₹17.00/kg but still posts ₹4,251.
2. Leave **Direct purchase** selected for a purchase without brokerage. Otherwise select the broker and one fee method. Add a missing name in Brokers first. Renaming a broker keeps the same account.
3. Check the material amount, fee and stock cost, then record the purchase. The server rounds calculated amounts to the nearest paise. The purchase and its charge post together.

| Method                 | Example for 250 kg at ₹17/kg | Brokerage |
| ---------------------- | ---------------------------- | --------- |
| Fixed amount           | ₹100                         | ₹100      |
| Per kg                 | ₹0.40 × 250                  | ₹100      |
| Per quintal            | ₹40 × 250 ÷ 100              | ₹100      |
| Percentage of material | 2% × ₹4,250                  | ₹85       |

A ₹100 fee brings this delivery to ₹4,350 or ₹17.40/kg. With 250 kg of stock worth ₹4,000 remaining, the new average is ₹8,350 ÷ 500 = ₹16.70/kg. A batch that uses 100 kg costs ₹1,670. The purchase register and spending total include the fee once. Broker payments settle the account without affecting stock, spending or posted batch costs.

## Settle a broker account

Choose the broker and check the **current** amount due across all dates. The opening and closing balances refer to the statement period. The ledger shows the purchase reference for each charge, separate dated payments and a running balance. Payments apply to the broker’s overall account.

- Enter a positive amount and payment date. For ₹300 due, entering ₹500 requires confirming a ₹200 advance. Cancelling leaves the ledger unchanged. On a stale warning, refresh and review the new balance.
- The next ₹250 charge uses that ₹200 credit and leaves ₹50 due. A correction that reduces charges below payments also leaves an advance. No refund or cash transfer happens automatically.
- For an error, review the original record, choose replacement or reversal, read the projected balance, give a reason and confirm. Reversing a purchase removes its charge and retains broker payments. To move a charge to a different broker, review and reverse the purchase and record it again against the correct broker, subject to stock checks.
- Mobile payment drafts are device-local and scoped to the account, environment and broker. Reopen the broker to resume. **Cancel payment** discards the draft. For an unconfirmed payment or correction, check the records first. Retry the original submission if needed. Clear a retry only after reconciliation. Posting and reports require a connection.

## Permissions

The dashboard still requires `admin.access`. Mobile uses the same workflow grants without requiring dashboard access. The migration assigns new broker permissions to the system administrator. Assign only the needed grants to other roles.

| Permission                               | Access                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| `purchases.create`                       | Select broker names for ingredient receipts. This alone gives no access to broker balances. |
| `purchases.read`                         | Read ingredient purchase details and export them.                                           |
| `brokers.manage`                         | Create and rename broker records.                                                           |
| `brokers.read`                           | Read broker statements and export PDFs.                                                     |
| `brokers.read` and `brokers.pay`         | Record broker payments and confirmed advances.                                              |
| `payments.create`                        | Record customer payments with remarks.                                                      |
| `receivables.read`                       | Read customer receipts, sales, balances and PDFs.                                           |
| System administrator with `admin.access` | Review, replace and reverse entries with a reason and view reversal history.                |

## Release and acceptance

Apply [the database migration](../../supabase/migrations/20261225111055_broker_finance.sql) before the updated API and dashboard. Release both mobile builds against the updated API. Older purchase requests still use a total, old receipts have blank remarks and earlier purchases have zero brokerage.

Local checks used temporary PostgreSQL with simulated Supabase identity, fixture-backed Chrome and an iPhone simulator preview. [The SQL regression](../../supabase/tests/036_broker_finance.sql) covers costing, recovery, stale reviews, advances, reversals and permissions. The two-session payment check left ₹30 due after one of two competing ₹70 payments against a ₹100 balance and required a fresh confirmation for the second payment.

Before release, use the same authorised test environment on all three clients. Record a purchase on Android, verify its statement on web and iOS, then confirm and cancel advances on each phone. Test a lost response and restart, revoke a grant and check access again. Compare a settled receipt, a long remark and a statement spanning more than 50 rows across screens and PDFs. Verify native preview and sharing on each platform. These device and shared-environment checks remain open.
