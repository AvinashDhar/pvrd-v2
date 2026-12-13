import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  boolean,
  datetime,
  decimal,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export function newId() {
  return randomUUID();
}

function id() {
  return varchar("id", { length: 36 }).$defaultFn(newId).primaryKey();
}

function ref(name: string) {
  return varchar(name, { length: 36 });
}

export const userTypes = ["retailer", "contractor", "consumer"] as const;
export const accountStatuses = ["pending", "active", "inactive", "blocked"] as const;
export type UserType = (typeof userTypes)[number];
export type AccountStatus = (typeof accountStatuses)[number];
const visibilities = ["active", "inactive", "hidden"] as const;
const inquiryStatuses = ["pending", "contacted", "closed"] as const;
const loyaltyKinds = ["earn", "redeem"] as const;

function visibility(name = "status") {
  return mysqlEnum(name, [...visibilities]);
}

export const users = mysqlTable(
  "users",
  {
    id: id(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 255 }).unique(),
    mobile: varchar("mobile", { length: 32 }).notNull().unique(),
    whatsapp: varchar("whatsapp", { length: 32 }),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    userType: mysqlEnum("user_type", [...userTypes]).notNull(),
    state: varchar("state", { length: 120 }),
    city: varchar("city", { length: 120 }),
    pinCode: varchar("pin_code", { length: 12 }),
    addressLine1: varchar("address_line1", { length: 255 }),
    addressLine2: varchar("address_line2", { length: 255 }),
    photoUrl: text("photo_url"),
    photoKey: varchar("photo_key", { length: 255 }),
    /** Shop or firm name. Required for retailer accounts. */
    businessName: varchar("business_name", { length: 160 }),
    /** Optional GSTIN collected at retailer signup. */
    gstNumber: varchar("gst_number", { length: 15 }),
    visitingCardUrl: text("visiting_card_url"),
    visitingCardKey: varchar("visiting_card_key", { length: 255 }),
    /** Permanent 8-char carpenter code (e.g. RITE3210). Set once at registration for contractors. */
    carpenterCode: varchar("carpenter_code", { length: 8 }).unique(),
    /** Unique referral code for this customer. */
    referralCode: varchar("referral_code", { length: 16 }).unique(),
    /** User who referred this account, if any. */
    referredByUserId: ref("referred_by_user_id"),
    /** Admin who created this account (audit). Null for self-signup. */
    createdByAdminId: ref("created_by_admin_id"),
    status: mysqlEnum("status", [...accountStatuses]).default("active").notNull(),
    blockReason: text("block_reason"),
    lastLoginAt: datetime("last_login_at", { mode: "date" }),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("users_type_idx").on(table.userType),
    index("users_status_idx").on(table.status),
    index("users_referred_by_idx").on(table.referredByUserId),
  ],
);

export const userSessions = mysqlTable(
  "user_sessions",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [index("user_sessions_user_idx").on(table.userId)],
);

export const categories = mysqlTable(
  "categories",
  {
    id: id(),
    name: varchar("name", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull().unique(),
    imageUrl: text("image_url"),
    imageKey: varchar("image_key", { length: 255 }),
    description: text("description"),
    status: visibility().default("active").notNull(),
    /** Manual storefront/admin order. Lower first. Existing rows backfilled to 0. */
    sortOrder: int("sort_order").default(0).notNull(),
    fieldSchema: json("field_schema").notNull(),
    variantSchema: json("variant_schema").notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [index("categories_sort_idx").on(table.sortOrder, table.name)],
);

/** Optional grouping under a category. Same content shape as categories (image + field schemas), scoped to a parent. */
export const subcategories = mysqlTable(
  "subcategories",
  {
    id: id(),
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    /** Null = direct child of the category. Set to nest under another subcategory in the same category. */
    parentId: ref("parent_id"),
    name: varchar("name", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull(),
    imageUrl: text("image_url"),
    imageKey: varchar("image_key", { length: 255 }),
    description: text("description"),
    status: visibility().default("active").notNull(),
    fieldSchema: json("field_schema").notNull(),
    variantSchema: json("variant_schema").notNull(),
    sortOrder: int("sort_order").default(0).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("subcategories_category_idx").on(table.categoryId),
    index("subcategories_parent_idx").on(table.parentId),
    uniqueIndex("subcategories_category_slug_uidx").on(table.categoryId, table.slug),
  ],
);

export const brands = mysqlTable("brands", {
  id: id(),
  name: varchar("name", { length: 160 }).notNull(),
  logoUrl: text("logo_url"),
  logoKey: varchar("logo_key", { length: 255 }),
  description: text("description"),
  status: visibility().default("active").notNull(),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const brandCategories = mysqlTable(
  "brand_categories",
  {
    brandId: ref("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.brandId, table.categoryId] })],
);

export const products = mysqlTable(
  "products",
  {
    id: id(),
    /** Canonical/primary category. Kept for backward compatibility; also mirrored in product_categories. */
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id),
    /** Optional; null means the product sits only under its category (existing rows stay valid). */
    subcategoryId: ref("subcategory_id").references(() => subcategories.id, { onDelete: "set null" }),
    brandId: ref("brand_id").references(() => brands.id),
    name: varchar("name", { length: 255 }).notNull(),
    sku: varchar("sku", { length: 64 }),
    /** Separate from SKU. Never substituted for sku. */
    productCode: varchar("product_code", { length: 64 }),
    mrp: decimal("mrp", { precision: 12, scale: 2 }).notNull(),
    /** Trade / dealer price. */
    price: decimal("price", { precision: 12, scale: 2 }).notNull(),
    /** Absolute contractor/carpenter selling price. Null falls back to trade price in resolvers. */
    contractorPrice: decimal("contractor_price", { precision: 12, scale: 2 }),
    /** Absolute consumer selling price. Null falls back to MRP in resolvers. */
    consumerPrice: decimal("consumer_price", { precision: 12, scale: 2 }),
    /** Optional % used when deriving contractor/consumer prices in admin (rounded to whole rupees). */
    contractorDiscount: decimal("contractor_discount", { precision: 5, scale: 2 }),
    consumerDiscount: decimal("consumer_discount", { precision: 5, scale: 2 }),
    points: int("points").default(0),
    /** Denormalized favourite count for Most Liked listings. Updated via favourites service. */
    favouriteCount: int("favourite_count").default(0).notNull(),
    description: text("description"),
    /** Free-text search keywords for admin; not shown on storefront or mobile listings. */
    attributesText: text("attributes_text"),
    /** Parsed attribute tokens from attributesText (", " separated). */
    attributesList: json("attributes_list").$type<string[]>().default([]),
    attributes: json("attributes").$type<Record<string, unknown>>().default({}),
    status: visibility().default("active").notNull(),
    /** When true, product stays listed but cannot be added to quotations. */
    outOfStock: boolean("out_of_stock").default(false).notNull(),
    launchedAt: datetime("launched_at", { mode: "date" }),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("products_category_idx").on(table.categoryId),
    index("products_subcategory_idx").on(table.subcategoryId),
    index("products_brand_idx").on(table.brandId),
    index("products_sku_idx").on(table.sku),
    index("products_product_code_idx").on(table.productCode),
    index("products_status_idx").on(table.status),
    index("products_launched_idx").on(table.launchedAt),
    index("products_favourite_count_idx").on(table.favouriteCount),
  ],
);

/** Many-to-many category assignment. Primary categoryId on products stays in sync as the first/canonical row. */
export const productCategories = mysqlTable(
  "product_categories",
  {
    productId: ref("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    subcategoryId: ref("subcategory_id").references(() => subcategories.id, { onDelete: "set null" }),
    isPrimary: boolean("is_primary").default(false).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.categoryId] }),
    index("product_categories_category_idx").on(table.categoryId),
    index("product_categories_subcategory_idx").on(table.subcategoryId),
  ],
);

export const productVariants = mysqlTable("product_variants", {
  id: id(),
  productId: ref("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  finish: varchar("finish", { length: 120 }),
  size: varchar("size", { length: 120 }),
  price: decimal("price", { precision: 12, scale: 2 }),
  copyPriceFromParent: boolean("copy_price_from_parent").default(false),
  attributes: json("attributes").$type<Record<string, unknown>>().default({}),
  sortOrder: int("sort_order").default(0),
});

export const productImages = mysqlTable("product_images", {
  id: id(),
  productId: ref("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  variantId: ref("variant_id").references(() => productVariants.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  objectKey: varchar("object_key", { length: 255 }),
  sortOrder: int("sort_order").default(0).notNull(),
  isPrimary: boolean("is_primary").default(false).notNull(),
});

export const banners = mysqlTable("banners", {
  id: id(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  imageUrl: text("image_url").notNull(),
  imageKey: varchar("image_key", { length: 255 }),
  type: varchar("type", { length: 40 }).notNull(),
  linkType: varchar("link_type", { length: 40 }).default("none").notNull(),
  linkId: varchar("link_id", { length: 36 }),
  redirectUrl: text("redirect_url"),
  startAt: datetime("start_at", { mode: "date" }),
  endAt: datetime("end_at", { mode: "date" }),
  status: visibility().default("active").notNull(),
  sortOrder: int("sort_order").default(0),
});

export const notifications = mysqlTable("notifications", {
  id: id(),
  title: varchar("title", { length: 200 }).notNull(),
  message: text("message").notNull(),
  imageUrl: text("image_url"),
  imageKey: varchar("image_key", { length: 255 }),
  type: varchar("type", { length: 40 }).notNull(),
  audience: varchar("audience", { length: 40 }).notNull(),
  linkId: varchar("link_id", { length: 36 }),
  redirectUrl: text("redirect_url"),
  status: varchar("status", { length: 40 }).notNull(),
  scheduledAt: datetime("scheduled_at", { mode: "date" }),
  recipientCount: int("recipient_count").default(0),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
}, (table) => [index("notifications_link_idx").on(table.linkId)]);

export const notificationReads = mysqlTable(
  "notification_reads",
  {
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    notificationId: ref("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    readAt: datetime("read_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.notificationId] })],
);

export const offers = mysqlTable("offers", {
  id: id(),
  name: varchar("name", { length: 200 }).notNull(),
  scope: varchar("scope", { length: 40 }).notNull(),
  type: varchar("type", { length: 40 }).notNull(),
  targetId: varchar("target_id", { length: 64 }),
  startAt: datetime("start_at", { mode: "date" }),
  endAt: datetime("end_at", { mode: "date" }),
  status: visibility().default("active").notNull(),
});

export const inquiries = mysqlTable("inquiries", {
  id: id(),
  name: varchar("name", { length: 160 }).notNull(),
  type: varchar("type", { length: 40 }).notNull(),
  subject: varchar("subject", { length: 200 }).notNull(),
  productId: ref("product_id"),
  status: mysqlEnum("status", [...inquiryStatuses]).default("pending").notNull(),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const reviews = mysqlTable("reviews", {
  id: id(),
  consumerId: ref("consumer_id").notNull(),
  contractorId: ref("contractor_id").notNull(),
  rating: int("rating").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  status: varchar("status", { length: 40 }).default("pending").notNull(),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const catalogues = mysqlTable(
  "catalogues",
  {
    id: id(),
    categoryId: ref("category_id")
      .notNull()
      .references(() => categories.id),
    pdfUrl: text("pdf_url"),
    pdfKey: varchar("pdf_key", { length: 255 }),
    status: varchar("status", { length: 40 }).default("draft").notNull(),
    generatedAt: datetime("generated_at", { mode: "date" }),
  },
  (table) => [index("catalogues_category_idx").on(table.categoryId)],
);

export const activityLogs = mysqlTable("activity_logs", {
  id: id(),
  title: varchar("title", { length: 255 }).notNull(),
  entityType: varchar("entity_type", { length: 40 }),
  entityId: varchar("entity_id", { length: 64 }),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const settings = mysqlTable("settings", {
  id: varchar("id", { length: 32 }).primaryKey().default("company"),
  companyName: varchar("company_name", { length: 160 }).notNull(),
  tagline: varchar("tagline", { length: 200 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 40 }),
  website: varchar("website", { length: 255 }),
  address: text("address"),
  logoUrl: text("logo_url"),
  logoKey: varchar("logo_key", { length: 255 }),
  showRates: boolean("show_rates").default(true).notNull(),
  social: json("social").$type<CompanySocial>().default({}),
});

export type CompanySocial = {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  showRates?: boolean;
};

export const admins = mysqlTable(
  "admins",
  {
    id: id(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    mobile: varchar("mobile", { length: 32 }).unique(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [index("admins_mobile_idx").on(table.mobile)],
);

export const adminSessions = mysqlTable(
  "admin_sessions",
  {
    id: id(),
    adminId: ref("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [index("admin_sessions_admin_idx").on(table.adminId)],
);

export const feedPostStatuses = ["draft", "published", "archived"] as const;
export const feedPostAudiences = ["all", "retailer", "contractor", "consumer", "trade"] as const;
export const feedPostLinkTypes = ["none", "product", "offer", "catalogue", "url"] as const;
export type FeedPostStatus = (typeof feedPostStatuses)[number];
export type FeedPostAudience = (typeof feedPostAudiences)[number];
export type FeedPostLinkType = (typeof feedPostLinkTypes)[number];

/** Company posts shown on the public news feed. Customers do not author these. */
export const feedPosts = mysqlTable(
  "feed_posts",
  {
    id: id(),
    authorAdminId: ref("author_admin_id").references(() => admins.id, { onDelete: "set null" }),
    title: varchar("title", { length: 200 }),
    body: text("body").notNull(),
    audience: mysqlEnum("audience", [...feedPostAudiences]).default("all").notNull(),
    status: mysqlEnum("status", [...feedPostStatuses]).default("draft").notNull(),
    pinned: boolean("pinned").default(false).notNull(),
    linkType: mysqlEnum("link_type", [...feedPostLinkTypes]).default("none").notNull(),
    linkId: varchar("link_id", { length: 64 }),
    linkUrl: text("link_url"),
    ctaLabel: varchar("cta_label", { length: 80 }),
    publishAt: datetime("publish_at", { mode: "date" }),
    expiresAt: datetime("expires_at", { mode: "date" }),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("feed_posts_status_idx").on(table.status),
    index("feed_posts_audience_idx").on(table.audience),
    index("feed_posts_publish_idx").on(table.publishAt),
  ],
);

export const feedPostImages = mysqlTable(
  "feed_post_images",
  {
    id: id(),
    postId: ref("post_id")
      .notNull()
      .references(() => feedPosts.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    objectKey: varchar("object_key", { length: 255 }),
    sortOrder: int("sort_order").default(0).notNull(),
  },
  (table) => [index("feed_post_images_post_idx").on(table.postId)],
);

export const loyaltyRules = mysqlTable("loyalty_rules", {
  id: id(),
  name: varchar("name", { length: 160 }).notNull(),
  kind: mysqlEnum("kind", [...loyaltyKinds]).notNull(),
  scope: varchar("scope", { length: 40 }).notNull(),
  targetId: varchar("target_id", { length: 64 }),
  points: int("points"),
  minPurchase: decimal("min_purchase", { precision: 12, scale: 2 }),
  conversionRate: decimal("conversion_rate", { precision: 12, scale: 4 }),
  maxRedeemPerOrder: int("max_redeem_per_order"),
  status: visibility().default("active").notNull(),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const loyaltyWallets = mysqlTable("loyalty_wallets", {
  id: id(),
  userId: ref("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  available: int("available").default(0).notNull(),
  redeemed: int("redeemed").default(0).notNull(),
  expired: int("expired").default(0).notNull(),
  updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const loyaltyTransactions = mysqlTable(
  "loyalty_transactions",
  {
    id: id(),
    walletId: ref("wallet_id")
      .notNull()
      .references(() => loyaltyWallets.id, { onDelete: "cascade" }),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 40 }).notNull(),
    points: int("points").notNull(),
    note: text("note"),
    /** Optional link to order / return / referral source. */
    sourceType: varchar("source_type", { length: 40 }),
    sourceId: varchar("source_id", { length: 64 }),
    /** Product line this earn/deduct applies to (null for wallet-level ops). */
    productId: ref("product_id"),
    orderItemId: ref("order_item_id"),
    expiresAt: datetime("expires_at", { mode: "date" }),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("loyalty_tx_user_idx").on(table.userId),
    index("loyalty_tx_source_idx").on(table.sourceType, table.sourceId),
    index("loyalty_tx_expires_idx").on(table.expiresAt),
  ],
);

/** FIFO earn batches for expiry and protected-balance redemption. */
export const loyaltyBatches = mysqlTable(
  "loyalty_batches",
  {
    id: id(),
    walletId: ref("wallet_id")
      .notNull()
      .references(() => loyaltyWallets.id, { onDelete: "cascade" }),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pointsOriginal: int("points_original").notNull(),
    pointsRemaining: int("points_remaining").notNull(),
    sourceType: varchar("source_type", { length: 40 }).notNull(),
    sourceId: varchar("source_id", { length: 64 }),
    earnedAt: datetime("earned_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  },
  (table) => [
    index("loyalty_batches_wallet_idx").on(table.walletId),
    index("loyalty_batches_expires_idx").on(table.expiresAt),
  ],
);

/** Product-line loyalty earn for return deductions (1.5× on returned lines only). */
export const loyaltyLinePoints = mysqlTable(
  "loyalty_line_points",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: ref("order_id").notNull(),
    orderItemId: ref("order_item_id").notNull(),
    productId: ref("product_id"),
    pointsEarned: int("points_earned").notNull(),
    pointsDeducted: int("points_deducted").default(0).notNull(),
    sellingRate: decimal("selling_rate", { precision: 12, scale: 2 }).notNull(),
    tradePrice: decimal("trade_price", { precision: 12, scale: 2 }).notNull(),
    eligible: boolean("eligible").default(false).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("loyalty_line_order_idx").on(table.orderId),
    uniqueIndex("loyalty_line_item_uidx").on(table.orderItemId),
  ],
);

/** Customer ↔ carpenter association. Code is permanent; association expires after 30 days. */
export const carpenterAssociations = mysqlTable(
  "carpenter_associations",
  {
    id: id(),
    customerId: ref("customer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    carpenterId: ref("carpenter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    carpenterCode: varchar("carpenter_code", { length: 8 }).notNull(),
    startedAt: datetime("started_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  },
  (table) => [
    index("carpenter_assoc_customer_idx").on(table.customerId),
    index("carpenter_assoc_carpenter_idx").on(table.carpenterId),
  ],
);

/** Tracks first-purchase referral reward so it cannot be paid twice. */
export const referralRewards = mysqlTable(
  "referral_rewards",
  {
    id: id(),
    referrerId: ref("referrer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referredId: ref("referred_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: ref("order_id").notNull(),
    pointsAwarded: int("points_awarded").notNull(),
    pointsClawedBack: int("points_clawed_back").default(0).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    uniqueIndex("referral_rewards_referred_uidx").on(table.referredId),
    index("referral_rewards_referrer_idx").on(table.referrerId),
  ],
);

export const loyaltyMilestones = mysqlTable(
  "loyalty_milestones",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    milestonePoints: int("milestone_points").notNull(),
    bonusPoints: int("bonus_points").notNull(),
    awardedAt: datetime("awarded_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [uniqueIndex("loyalty_milestones_user_milestone_uidx").on(table.userId, table.milestonePoints)],
);

export const reviewReplies = mysqlTable("review_replies", {
  id: id(),
  reviewId: ref("review_id")
    .notNull()
    .references(() => reviews.id, { onDelete: "cascade" }),
  contractorId: ref("contractor_id").notNull(),
  body: text("body").notNull(),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

export const quotationStatuses = ["open", "closed"] as const;
export const quotationOutcomes = ["pending", "accepted", "declined"] as const;
export const quotationAvailabilities = ["unspecified", "available", "limited", "unavailable"] as const;
export const quotationAuthorRoles = ["user", "admin"] as const;
export const quotationMessageKinds = ["comment", "request", "accept", "decline", "close", "reopen", "availability"] as const;
export type QuotationStatus = (typeof quotationStatuses)[number];
export type QuotationOutcome = (typeof quotationOutcomes)[number];
export type QuotationAvailability = (typeof quotationAvailabilities)[number];
export type QuotationMessageKind = (typeof quotationMessageKinds)[number];

/** One working list per account. Requesting a quotation copies these lines and clears them. */
export const quotationBucketItems = mysqlTable(
  "quotation_bucket_items",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: ref("variant_id").references(() => productVariants.id, { onDelete: "cascade" }),
    variantKey: varchar("variant_key", { length: 36 }).notNull().default(""),
    quantity: int("quantity").notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("quotation_bucket_user_idx").on(table.userId),
    uniqueIndex("quotation_bucket_line_idx").on(table.userId, table.productId, table.variantKey),
  ],
);

export const quotations = mysqlTable(
  "quotations",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reference: varchar("reference", { length: 20 }).notNull().unique(),
    status: mysqlEnum("status", [...quotationStatuses]).default("open").notNull(),
    outcome: mysqlEnum("outcome", [...quotationOutcomes]).default("pending").notNull(),
    note: text("note"),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    closedAt: datetime("closed_at", { mode: "date" }),
  },
  (table) => [
    index("quotations_user_idx").on(table.userId),
    index("quotations_status_idx").on(table.status),
    index("quotations_created_idx").on(table.createdAt),
  ],
);

export const quotationItems = mysqlTable(
  "quotation_items",
  {
    id: id(),
    quotationId: ref("quotation_id")
      .notNull()
      .references(() => quotations.id, { onDelete: "cascade" }),
    productId: ref("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: ref("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    productName: varchar("product_name", { length: 255 }).notNull(),
    sku: varchar("sku", { length: 64 }),
    finish: varchar("finish", { length: 120 }),
    size: varchar("size", { length: 120 }),
    unit: varchar("unit", { length: 40 }),
    packing: varchar("packing", { length: 80 }),
    quantity: int("quantity").notNull(),
    unitPrice: decimal("unit_price", { precision: 12, scale: 2 }).notNull(),
    priceLabel: varchar("price_label", { length: 16 }).notNull(),
    availability: mysqlEnum("availability", [...quotationAvailabilities]).default("unspecified").notNull(),
    leadTime: varchar("lead_time", { length: 120 }),
    itemNote: text("item_note"),
    sortOrder: int("sort_order").default(0).notNull(),
  },
  (table) => [index("quotation_items_quotation_idx").on(table.quotationId)],
);

export const quotationMessages = mysqlTable(
  "quotation_messages",
  {
    id: id(),
    quotationId: ref("quotation_id")
      .notNull()
      .references(() => quotations.id, { onDelete: "cascade" }),
    authorRole: mysqlEnum("author_role", [...quotationAuthorRoles]).notNull(),
    authorId: varchar("author_id", { length: 36 }).notNull(),
    authorName: varchar("author_name", { length: 160 }).notNull(),
    kind: mysqlEnum("kind", [...quotationMessageKinds]).notNull(),
    body: text("body").notNull(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 }).default(sql`(utc_timestamp(3))`).notNull(),
  },
  (table) => [index("quotation_messages_quotation_idx").on(table.quotationId, table.createdAt)],
);

export const analyticsEvents = mysqlTable(
  "analytics_events",
  {
    id: id(),
    type: varchar("type", { length: 40 }).notNull(),
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }).notNull(),
    userId: ref("user_id"),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("analytics_events_entity_idx").on(table.entityType, table.entityId),
    index("analytics_events_type_idx").on(table.type),
  ],
);

export const favourites = mysqlTable(
  "favourites",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: ref("variant_id").references(() => productVariants.id, { onDelete: "cascade" }),
    /** Empty string when favouriting the parent product (MySQL-safe unique key). */
    variantKey: varchar("variant_key", { length: 36 }).notNull().default(""),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    uniqueIndex("favourites_user_product_variant_uidx").on(table.userId, table.productId, table.variantKey),
    index("favourites_product_idx").on(table.productId),
    index("favourites_user_idx").on(table.userId),
  ],
);

export const galleryKinds = ["product", "category", "brand"] as const;
export type GalleryKind = (typeof galleryKinds)[number];

/** Central admin image gallery. Uploads are shared across devices for the same admin account. */
export const galleryAssets = mysqlTable(
  "gallery_assets",
  {
    id: id(),
    kind: mysqlEnum("kind", [...galleryKinds]).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    url: text("url").notNull(),
    objectKey: varchar("object_key", { length: 255 }),
    categoryId: ref("category_id").references(() => categories.id, { onDelete: "set null" }),
    subcategoryId: ref("subcategory_id").references(() => subcategories.id, { onDelete: "set null" }),
    brandId: ref("brand_id").references(() => brands.id, { onDelete: "set null" }),
    productId: ref("product_id").references(() => products.id, { onDelete: "set null" }),
    sku: varchar("sku", { length: 64 }),
    productCode: varchar("product_code", { length: 64 }),
    uploadedByAdminId: ref("uploaded_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("gallery_kind_idx").on(table.kind),
    index("gallery_category_idx").on(table.categoryId),
    index("gallery_brand_idx").on(table.brandId),
    index("gallery_sku_idx").on(table.sku),
    index("gallery_product_code_idx").on(table.productCode),
    index("gallery_name_idx").on(table.name),
  ],
);

import { salesOrderUnits, type SalesOrderSnapshotLine, type SalesOrderUnit } from "@/lib/orders/units";
export { salesOrderUnits, type SalesOrderSnapshotLine, type SalesOrderUnit };
export const salesOrderStatuses = ["saved", "shared", "cancelled"] as const;
export type SalesOrderStatus = (typeof salesOrderStatuses)[number];

/**
 * Admin/salesperson orders booked on behalf of customers.
 * Versioning: version 1 is the immutable original; version 2 is the latest edit (overwritten on each edit).
 */
export const salesOrders = mysqlTable(
  "sales_orders",
  {
    id: id(),
    reference: varchar("reference", { length: 20 }).notNull().unique(),
    customerId: ref("customer_id").references(() => users.id, { onDelete: "set null" }),
    customerName: varchar("customer_name", { length: 160 }).notNull(),
    customerMobile: varchar("customer_mobile", { length: 32 }).notNull(),
    customerAddress: text("customer_address"),
    createdByAdminId: ref("created_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
    createdByName: varchar("created_by_name", { length: 160 }).notNull(),
    status: mysqlEnum("status", [...salesOrderStatuses]).default("saved").notNull(),
    isEdited: boolean("is_edited").default(false).notNull(),
    remarks: text("remarks"),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    index("sales_orders_customer_idx").on(table.customerId),
    index("sales_orders_mobile_idx").on(table.customerMobile),
    index("sales_orders_created_idx").on(table.createdAt),
  ],
);

export const salesOrderVersions = mysqlTable(
  "sales_order_versions",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => salesOrders.id, { onDelete: "cascade" }),
    /** 1 = original (immutable), 2 = latest edited. */
    versionNumber: int("version_number").notNull(),
    remarks: text("remarks"),
    snapshot: json("snapshot").$type<SalesOrderSnapshot>().notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
    updatedAt: datetime("updated_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    uniqueIndex("sales_order_versions_order_version_uidx").on(table.orderId, table.versionNumber),
  ],
);

export const salesOrderItems = mysqlTable(
  "sales_order_items",
  {
    id: id(),
    orderId: ref("order_id")
      .notNull()
      .references(() => salesOrders.id, { onDelete: "cascade" }),
    versionNumber: int("version_number").notNull(),
    productId: ref("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: ref("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    isManual: boolean("is_manual").default(false).notNull(),
    particular: varchar("particular", { length: 255 }).notNull(),
    quantity: decimal("quantity", { precision: 12, scale: 2 }).notNull(),
    unit: varchar("unit", { length: 16 }).notNull(),
    quotedRate: decimal("quoted_rate", { precision: 12, scale: 2 }),
    sortOrder: int("sort_order").default(0).notNull(),
  },
  (table) => [
    index("sales_order_items_order_version_idx").on(table.orderId, table.versionNumber),
  ],
);

export type SalesOrderSnapshot = {
  customerName: string;
  customerMobile: string;
  customerAddress?: string | null;
  remarks?: string | null;
  lines: SalesOrderSnapshotLine[];
};

/** Daily OTP gate for admin sessions inside the user mobile app (24h validity). */
export const adminMobileOtps = mysqlTable(
  "admin_mobile_otps",
  {
    id: id(),
    adminId: ref("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    mobile: varchar("mobile", { length: 32 }).notNull(),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    verifiedAt: datetime("verified_at", { mode: "date" }),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [index("admin_mobile_otps_admin_idx").on(table.adminId)],
);

export const adminMobileSessions = mysqlTable(
  "admin_mobile_sessions",
  {
    id: id(),
    adminId: ref("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [index("admin_mobile_sessions_admin_idx").on(table.adminId)],
);

/** Latest price list file uploaded via Admin Panel (admin-only visibility in mobile). */
export const priceLists = mysqlTable("price_lists", {
  id: id(),
  title: varchar("title", { length: 200 }).notNull(),
  fileUrl: text("file_url").notNull(),
  fileKey: varchar("file_key", { length: 255 }),
  uploadedByAdminId: ref("uploaded_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
  createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
});

/** Customer product reviews shown on product details. */
export const productReviews = mysqlTable(
  "product_reviews",
  {
    id: id(),
    productId: ref("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: int("rating").notNull(),
    comment: text("comment"),
    createdAt: datetime("created_at", { mode: "date" }).default(sql`(utc_timestamp())`).notNull(),
  },
  (table) => [
    uniqueIndex("product_reviews_user_product_uidx").on(table.userId, table.productId),
    index("product_reviews_product_idx").on(table.productId),
    index("product_reviews_user_idx").on(table.userId),
  ],
);
