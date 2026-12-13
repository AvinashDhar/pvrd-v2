# Migration 0011 — Master Requirements Foundation

**File:** `web/drizzle/0011_master_requirements_foundation.sql`  
**Safe for production:** Additive only. No columns dropped. No product rows deleted.

## What changes

| Area | Change | Data impact |
|---|---|---|
| `users` | Profile fields, carpenter/referral codes | Existing users keep working; codes backfilled |
| `categories` | `sort_order` (default 0) | Current A–Z order until admin reorders |
| `subcategories` | Optional `parent_id` for nesting | Existing rows stay top-level (`NULL`) |
| `products` | `product_code`, `contractor_price`, `consumer_price`, `favourite_count`, `attributes_list` | Prices backfilled from MRP/trade; no overwrite of future edits |
| `product_categories` | M2M category links | Backfilled from `products.category_id` as primary |
| Loyalty | Batches, line points, referrals, milestones, carpenter associations | New tables; existing wallets/transactions untouched |
| Favourites / Gallery / Sales orders / Admin mobile OTP / Price lists | New tables | Empty until used |

## Apply

```bash
cd web
npm run db:migrate
```

## Backfill summary (inside migration)

1. `consumer_price ← mrp`, `contractor_price ← price` where null  
2. `product_code` from `attributes.productCode` when present  
3. `product_categories` mirrored from existing `category_id` / `subcategory_id`  
4. `referral_code` seeded from user id prefix  
5. `carpenter_code` for contractors: first 4 name letters + last 4 mobile digits; collisions uniquified  

## Rollback notes

Prefer forward fixes. If you must roll back:

- Drop only the **new** tables (`favourites`, `gallery_assets`, `sales_orders*`, `loyalty_batches`, `loyalty_line_points`, `carpenter_associations`, `referral_rewards`, `loyalty_milestones`, `admin_mobile_*`, `price_lists`, `product_categories`).
- New **columns** on `users` / `categories` / `subcategories` / `products` / `loyalty_transactions` can remain (nullable/defaulted) without breaking older app builds.

## App compatibility

- Keep writing `products.category_id` as the canonical/primary category.
- Resolvers use `COALESCE(consumer_price, mrp)` and `COALESCE(contractor_price, price)`.
- Mobile and web should deploy after migrate so they can read the new fields; older clients ignore unknown JSON keys.

## Confirm before going live (from requirements Part 6 note)

- Exact loyalty expiry mapping for non-retailer types (defaults: contractor 180d, consumer 365d).
- Bonus treatment after partial redemption/returns.
