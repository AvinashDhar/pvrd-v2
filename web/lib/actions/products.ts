"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  activityLogs,
  newId,
  productCategories,
  productImages,
  productVariants,
  products,
} from "@/lib/db/schema";
import { getAdminSession } from "@/lib/auth/session";
import { parseAttributesList } from "@/lib/catalogue/attributes";
import { getCategory, getProduct, getSubcategory } from "@/lib/catalogue/queries";
import { buildEffectiveVariantFields, parseCustomVariantFields } from "@/lib/catalogue/variant-fields";
import { resolveProductSubcategory } from "@/lib/actions/subcategories";
import { markProductCataloguesStale } from "@/lib/catalogues/freshness";
import { removeStoredImage, storeImage } from "@/lib/storage/images";
import { collectProductUploadFiles, validateProductUploads } from "@/lib/storage/upload-limits";
import { flash } from "@/lib/flash";
import { formError } from "@/lib/forms";
import { discountedPrice, moneyAmount, pricingFieldHelp, roundRupee } from "@/lib/pricing";
import { announceProductLaunch, removeLaunchNotices } from "@/lib/launches";

function refresh(id?: string) {
  revalidatePath("/admin/products");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/brands");
  revalidatePath("/");
  revalidatePath("/notifications");
  if (id) {
    revalidatePath(`/admin/products/${id}`);
    revalidatePath(`/products/${id}`);
  }
}

type VariantInput = {
  id?: string;
  hasImage?: boolean;
  existingImages?: ImageInput[];
  newPrimary?: boolean;
  values?: Record<string, string>;
  copy?: Record<string, boolean>;
};

type ImageInput = { id: string; isPrimary?: boolean };

function money(value: FormDataEntryValue | null, max = 9_999_999_999.99) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0 || number > max) return null;
  return number.toFixed(2);
}

export async function saveProduct(_previous: { error: string; field?: string } | null, formData: FormData) {
  const session = await getAdminSession();
  if (!session) return formError("Sign in again.");

  const id = String(formData.get("id") ?? "");
  const current = id ? await getProduct(id) : null;
  if (id && !current) return formError("Product was not found.");

  const category = await getCategory(String(formData.get("categoryId") ?? ""));
  if (!category) return formError("Choose a category.", "categoryId");
  const switchingToClosed = !current || current.categoryId !== category.id;
  if (switchingToClosed && category.status !== "active") {
    return formError("Hidden categories cannot take new products.", "categoryId");
  }
  const subcategoryResult = await resolveProductSubcategory(
    category.id,
    String(formData.get("subcategoryId") ?? ""),
    current?.subcategoryId,
  );
  if (!subcategoryResult.ok) {
    return formError(subcategoryResult.error, "subcategoryId");
  }
  const subcategory = subcategoryResult.subcategoryId
    ? await getSubcategory(subcategoryResult.subcategoryId)
    : null;
  const schemaFields = subcategory?.fields?.length ? subcategory.fields : category.fields;
  const schemaVariantFields = subcategory?.variantFields?.length
    ? subcategory.variantFields
    : category.variantFields;

  const name = String(formData.get("name") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim();
  const productCode = String(formData.get("productCode") ?? "").trim();
  const mrp = money(formData.get("mrp"));
  const priceText = String(formData.get("price") ?? "").trim();
  const price = money(formData.get("price"));
  if (!name) return formError("Product name is required.", "name");
  if (name.length > 255) return formError("Name must be 255 characters or fewer.", "name");
  if (sku.length > 64) return formError("SKU must be 64 characters or fewer.", "sku");
  if (productCode.length > 64) return formError("Product code must be 64 characters or fewer.", "productCode");
  if (!mrp) return formError("Enter an MRP of 0 or more.", "mrp");
  const priceField = schemaFields.find((field) => field.key === "price");
  const tradeLabel = pricingFieldHelp.price.label;
  if (priceText && !price) return formError(`Enter a valid ${tradeLabel.toLowerCase()}.`, "price");
  if (priceField?.required && !price) return formError(`${tradeLabel} is required.`, "price");
  const storedPrice = price ?? mrp;
  const mrpNumber = moneyAmount(mrp) ?? 0;
  const tradeNumber = moneyAmount(storedPrice) ?? mrpNumber;

  const contractorDiscount = money(formData.get("contractorDiscount"), 999.99);
  const consumerDiscount = money(formData.get("consumerDiscount"), 999.99);
  let contractorPrice = money(formData.get("contractorPrice"));
  let consumerPrice = money(formData.get("consumerPrice"));
  // When an absolute price is omitted but a discount % is provided, derive and round to whole rupees.
  if (!contractorPrice && contractorDiscount != null) {
    contractorPrice = discountedPrice(tradeNumber, Number(contractorDiscount)).toFixed(2);
  } else if (contractorPrice) {
    contractorPrice = roundRupee(Number(contractorPrice)).toFixed(2);
  }
  if (!consumerPrice && consumerDiscount != null) {
    consumerPrice = discountedPrice(mrpNumber, Number(consumerDiscount)).toFixed(2);
  } else if (consumerPrice) {
    consumerPrice = roundRupee(Number(consumerPrice)).toFixed(2);
  }

  const brandField = schemaFields.find((field) => field.key === "brand");
  const brandId = String(formData.get("brandId") ?? "");
  if ((brandField?.required ?? true) && !brandId) return formError("Choose a brand.", "brandId");
  for (const key of ["contractorDiscount", "consumerDiscount"] as const) {
    const field = schemaFields.find((item) => item.key === key);
    const raw = String(formData.get(key) ?? "").trim();
    if (!raw) {
      if (field?.required) return formError(`${field.label} is required.`, key);
      continue;
    }
    if (!money(formData.get(key), 999.99)) return formError(`${field?.label ?? "Discount"} must be between 0 and 999.99.`, key);
  }
  const points = Number(formData.get("points") ?? 0);
  if (!Number.isInteger(points) || points < 0 || points > 1_000_000) {
    return formError("Points must be a whole number from 0 to 1000000.", "points");
  }
  const attributesText = String(formData.get("attributesText") ?? "").trim();
  if (attributesText.length > 4000) {
    return formError("Attributes must be 4000 characters or fewer.", "attributesText");
  }
  const attributesList = parseAttributesList(attributesText);

  const extraCategoryIds = formData
    .getAll("extraCategoryIds")
    .map((value) => String(value).trim())
    .filter((value) => value && value !== category.id);

  let customVariantFields = [] as ReturnType<typeof parseCustomVariantFields>;
  try {
    const parsedCustom = JSON.parse(String(formData.get("customVariantFields") ?? "[]"));
    customVariantFields = parseCustomVariantFields(parsedCustom);
  } catch {
    customVariantFields = current?.customVariantFields ?? [];
  }
  const effectiveVariantFields = buildEffectiveVariantFields(
    schemaFields,
    schemaVariantFields,
    customVariantFields,
  );

  let attributes: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(String(formData.get("attributes") ?? "{}"));
    if (parsed && typeof parsed === "object") {
      attributes = Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).map(([key, value]) => [key, String(value ?? "")]),
      );
    }
  } catch {
    return formError("Product specifications could not be read.");
  }
  if (current?.attributes && typeof current.attributes === "object") {
    const previous = Object.fromEntries(
      Object.entries(current.attributes)
        .filter(([key]) => !key.startsWith("_"))
        .map(([key, value]) => [key, String(value ?? "")]),
    );
    attributes = { ...previous, ...attributes };
  }
  if (customVariantFields.length > 0) {
    attributes._customVariantFields = customVariantFields;
  }

  for (const field of schemaFields) {
    if (!field.required || field.type === "image") continue;
    if (
      [
        "image",
        "brand",
        "name",
        "sku",
        "productCode",
        "mrp",
        "price",
        "contractorPrice",
        "consumerPrice",
        "contractorDiscount",
        "consumerDiscount",
        "points",
        "description",
      ].includes(field.key)
    ) {
      continue;
    }
    if (!String(attributes[field.key] ?? "").trim()) return formError(`${field.label} is required.`, field.key);
  }

  const uploadError = validateProductUploads(collectProductUploadFiles(formData));
  if (uploadError) return formError(uploadError, "images");

  const values = {
    categoryId: category.id,
    subcategoryId: subcategoryResult.subcategoryId,
    brandId: brandId || null,
    name,
    sku: sku || null,
    productCode: productCode || null,
    mrp,
    price: storedPrice,
    contractorPrice: contractorPrice,
    consumerPrice: consumerPrice,
    contractorDiscount,
    consumerDiscount,
    points,
    description: String(formData.get("description") ?? "").trim() || null,
    attributesText: attributesText || null,
    attributesList,
    attributes,
    status: (["active", "inactive", "hidden"].includes(String(formData.get("status")))
      ? String(formData.get("status"))
      : "active") as "active" | "inactive" | "hidden",
    outOfStock: formData.get("outOfStock") === "on" || formData.get("outOfStock") === "1",
    updatedAt: new Date(),
  };

  const publishing = values.status === "active" && !values.outOfStock && (!current || !current.launchedAt);
  const productId = current?.id ?? newId();
  if (current) {
    await db.update(products).set(values).where(eq(products.id, productId));
  } else {
    await db.insert(products).values({ id: productId, ...values, launchedAt: null });
  }

  await syncProductCategories(productId, category.id, subcategoryResult.subcategoryId, extraCategoryIds);

  try {
    await syncImages(productId, formData, !current);
  } catch (error) {
    if (!current) await discardProduct(productId);
    return formError(error instanceof Error ? error.message : "Image upload failed.", "images");
  }

  try {
    await syncVariants(productId, formData, effectiveVariantFields, {
      name,
      sku,
      productCode,
      description: String(formData.get("description") ?? "").trim(),
      mrp,
      price: storedPrice,
      contractorPrice: values.contractorPrice ?? "",
      consumerPrice: values.consumerPrice ?? "",
      contractorDiscount: values.contractorDiscount ?? "",
      consumerDiscount: values.consumerDiscount ?? "",
      points: String(values.points),
      attributes: Object.fromEntries(
        Object.entries(attributes)
          .filter(([key]) => !key.startsWith("_"))
          .map(([key, value]) => [key, String(value ?? "")]),
      ),
    });
  } catch (error) {
    if (!current) await discardProduct(productId);
    return formError(error instanceof Error ? error.message : "Variants could not be saved.", "variants");
  }

  const images = await db
    .select({ id: productImages.id })
    .from(productImages)
    .where(and(eq(productImages.productId, productId), isNull(productImages.variantId)));
  if (images.length === 0) {
    if (!current) await discardProduct(productId);
    return formError("Upload at least one product image.", "images");
  }

  if (publishing) {
    const launchedAt = new Date();
    await db.update(products).set({ launchedAt }).where(eq(products.id, productId));
    const saved = await getProduct(productId);
    if (saved) await announceProductLaunch(saved);
  }

  await db.insert(activityLogs).values({
    title: `${session.name} ${current ? "updated" : "added"} product ${name}`,
    entityType: "product",
    entityId: productId,
  });
  await markProductCataloguesStale(
    [productId],
    [current?.categoryId, category.id, ...(current?.extraCategoryIds ?? []), ...extraCategoryIds],
  );
  refresh(productId);
  await flash("success", current ? "Product updated." : "Product added.");
  redirect(`/admin/products/${productId}`);
}

async function syncImages(productId: string, formData: FormData, isNew: boolean) {
  let existing: ImageInput[] = [];
  if (!isNew) {
    try {
      existing = JSON.parse(String(formData.get("existingImages") ?? "[]"));
    } catch {
      throw new Error("Existing images could not be read.");
    }
  }

  const current = await db
    .select()
    .from(productImages)
    .where(and(eq(productImages.productId, productId), isNull(productImages.variantId)));
  const keep = new Set(existing.map((image) => image.id));
  for (const image of current) {
    if (!keep.has(image.id)) {
      await removeStoredImage(image.url, image.objectKey);
      await db.delete(productImages).where(eq(productImages.id, image.id));
    }
  }

  let primaryAssigned = false;
  for (const [index, image] of existing.entries()) {
    const isPrimary = Boolean(image.isPrimary) && !primaryAssigned;
    if (isPrimary) primaryAssigned = true;
    await db
      .update(productImages)
      .set({ sortOrder: index, isPrimary })
      .where(eq(productImages.id, image.id));
  }

  const uploads = formData.getAll("images").filter((file): file is File => file instanceof File && file.size > 0);
  const preferNew = formData.get("newPrimary") === "on" && uploads.length > 0;
  if (preferNew) {
    primaryAssigned = false;
    await db
      .update(productImages)
      .set({ isPrimary: false })
      .where(and(eq(productImages.productId, productId), isNull(productImages.variantId)));
  }

  for (const [index, file] of uploads.entries()) {
    const stored = await storeImage(file, { folder: "products", id: productId });
    const isPrimary = !primaryAssigned && (preferNew ? index === 0 : existing.length === 0 && index === 0);
    if (isPrimary) primaryAssigned = true;
    await db.insert(productImages).values({
      id: stored.id,
      productId,
      url: stored.url,
      objectKey: stored.key,
      sortOrder: existing.length + index,
      isPrimary,
    });
  }

  if (!primaryAssigned) {
    const [first] = await db
      .select({ id: productImages.id })
      .from(productImages)
      .where(and(eq(productImages.productId, productId), isNull(productImages.variantId)))
      .limit(1);
    if (first) await db.update(productImages).set({ isPrimary: true }).where(eq(productImages.id, first.id));
  }
}

async function syncVariants(
  productId: string,
  formData: FormData,
  fields: { key: string; label: string; type: string; required: boolean }[],
  parent: {
    name: string;
    sku: string;
    productCode: string;
    description: string;
    mrp: string;
    price: string;
    contractorPrice: string;
    consumerPrice: string;
    contractorDiscount: string;
    consumerDiscount: string;
    points: string;
    attributes: Record<string, string>;
  },
) {
  let submitted: VariantInput[] = [];
  try {
    submitted = JSON.parse(String(formData.get("variants") ?? "[]"));
  } catch {
    throw new Error("Variants could not be read.");
  }
  if (!Array.isArray(submitted)) submitted = [];

  const current = await db.select().from(productVariants).where(eq(productVariants.productId, productId));
  const keep = new Set<string>();
  const parentValue = (key: string) => {
    if (key === "name") return parent.name;
    if (key === "sku") return parent.sku;
    if (key === "productCode") return parent.productCode;
    if (key === "description") return parent.description;
    if (key === "mrp") return parent.mrp;
    if (key === "price") return parent.price;
    if (key === "contractorPrice") return parent.contractorPrice;
    if (key === "consumerPrice") return parent.consumerPrice;
    if (key === "contractorDiscount") return parent.contractorDiscount;
    if (key === "consumerDiscount") return parent.consumerDiscount;
    if (key === "points") return parent.points;
    return parent.attributes[key] ?? "";
  };

  for (const [index, variant] of submitted.entries()) {
    const copy = variant.copy ?? {};
    const raw = variant.values ?? {};
    const read = (key: string) => String(copy[key] ? parentValue(key) : raw[key] ?? "").trim();
    const files = formData
      .getAll(`variantImage_${index}`)
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const hasFiles = files.length > 0;
    const existingImages = Array.isArray(variant.existingImages) ? variant.existingImages : null;
    const hasSavedImages = existingImages ? existingImages.length > 0 : Boolean(variant.hasImage);
    const filled = fields.some((field) => field.type !== "image" && read(field.key)) || hasFiles || hasSavedImages;
    if (!filled) continue;

    for (const field of fields) {
      if (field.type === "image") {
        if (field.required && !hasFiles && !hasSavedImages) {
          throw new Error(`${field.label} is required on each variant.`);
        }
        continue;
      }
      if (field.required && !read(field.key)) throw new Error(`${field.label} is required on Variant ${index + 1}.`);
    }

    const variantMrp = money(read("mrp"));
    const variantTrade = money(read("price"));
    const variantContractorPrice = money(read("contractorPrice"));
    const variantConsumerPrice = money(read("consumerPrice"));
    if (!variantMrp) throw new Error(`MRP is required on Variant ${index + 1} (0 or more).`);
    if (!variantTrade) throw new Error(`Trade price is required on Variant ${index + 1} (0 or more).`);
    if (!variantContractorPrice) throw new Error(`Contractor price is required on Variant ${index + 1} (0 or more).`);
    if (!variantConsumerPrice) throw new Error(`Consumer price is required on Variant ${index + 1} (0 or more).`);

    const name =
      read("name") ||
      [read("finish"), read("size")].filter(Boolean).join(" ") ||
      `Variant ${index + 1}`;
    const existing = current.find((row) => row.id === variant.id);
    const previousAttributes = existing?.attributes && typeof existing.attributes === "object" ? existing.attributes : {};
    const attributes: Record<string, unknown> = { ...previousAttributes, _copy: copy };
    delete attributes.description;
    for (const field of fields) {
      if (field.type === "image" || ["name", "finish", "size", "price", "image"].includes(field.key)) continue;
      attributes[field.key] = read(field.key);
    }
    attributes.mrp = variantMrp;
    attributes.contractorPrice = variantContractorPrice;
    attributes.consumerPrice = variantConsumerPrice;

    const values = {
      name,
      finish: read("finish") || null,
      size: read("size") || null,
      price: variantTrade,
      copyPriceFromParent: Boolean(copy.price),
      attributes,
      sortOrder: index,
    };
    let variantId = variant.id && current.some((row) => row.id === variant.id) ? variant.id : "";
    if (variantId) {
      await db.update(productVariants).set(values).where(eq(productVariants.id, variantId));
      keep.add(variantId);
    } else {
      variantId = newId();
      await db.insert(productVariants).values({ id: variantId, ...values, productId });
      keep.add(variantId);
    }

    const previous = await db.select().from(productImages).where(eq(productImages.variantId, variantId));
    if (existingImages !== null) {
      const keepIds = new Set(existingImages.map((image) => image.id));
      for (const image of previous) {
        if (!keepIds.has(image.id)) {
          await removeStoredImage(image.url, image.objectKey);
          await db.delete(productImages).where(eq(productImages.id, image.id));
        }
      }

      const preferNew = Boolean(variant.newPrimary) && hasFiles;
      let primaryAssigned = false;
      let keptCount = 0;
      for (const image of existingImages) {
        const owned = previous.find((row) => row.id === image.id);
        if (!owned) continue;
        const isPrimary = !preferNew && Boolean(image.isPrimary) && !primaryAssigned;
        if (isPrimary) primaryAssigned = true;
        await db
          .update(productImages)
          .set({ sortOrder: keptCount++, isPrimary })
          .where(eq(productImages.id, owned.id));
      }

      for (const [fileIndex, file] of files.entries()) {
        const stored = await storeImage(file, { folder: "variants", productId, id: variantId });
        const isPrimary = !primaryAssigned && (preferNew ? fileIndex === 0 : keptCount === 0 && fileIndex === 0);
        if (isPrimary) primaryAssigned = true;
        await db.insert(productImages).values({
          id: stored.id,
          productId,
          variantId,
          url: stored.url,
          objectKey: stored.key,
          sortOrder: keptCount + fileIndex,
          isPrimary,
        });
      }

      if (!primaryAssigned) {
        const [first] = await db
          .select({ id: productImages.id })
          .from(productImages)
          .where(eq(productImages.variantId, variantId))
          .orderBy(productImages.sortOrder)
          .limit(1);
        if (first) {
          await db.update(productImages).set({ isPrimary: true }).where(eq(productImages.id, first.id));
        }
      }
    } else if (hasFiles) {
      for (const image of previous) {
        await removeStoredImage(image.url, image.objectKey);
        await db.delete(productImages).where(eq(productImages.id, image.id));
      }
      for (const [fileIndex, file] of files.entries()) {
        const stored = await storeImage(file, { folder: "variants", productId, id: variantId });
        await db.insert(productImages).values({
          id: stored.id,
          productId,
          variantId,
          url: stored.url,
          objectKey: stored.key,
          sortOrder: fileIndex,
          isPrimary: fileIndex === 0,
        });
      }
    } else if (!variant.hasImage) {
      for (const image of previous) {
        await removeStoredImage(image.url, image.objectKey);
        await db.delete(productImages).where(eq(productImages.id, image.id));
      }
    }
  }

  for (const variant of current) {
    if (!keep.has(variant.id)) {
      const images = await db.select().from(productImages).where(eq(productImages.variantId, variant.id));
      for (const image of images) await removeStoredImage(image.url, image.objectKey);
      await db.delete(productVariants).where(eq(productVariants.id, variant.id));
    }
  }
}

export async function setProductStatus(formData: FormData) {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const product = await getProduct(id);
  if (!product || !["active", "hidden"].includes(status)) {
    return { error: "That product could not be updated." };
  }
  const publishing = status === "active" && !product.outOfStock && !product.launchedAt;
  await db
    .update(products)
    .set({
      status: status as "active" | "hidden",
      updatedAt: new Date(),
      ...(publishing ? { launchedAt: new Date() } : {}),
    })
    .where(eq(products.id, id));
  if (publishing) {
    const saved = await getProduct(id);
    if (saved) await announceProductLaunch(saved);
  }
  await db.insert(activityLogs).values({
    title: `${session.name} set ${product.name} to ${status}`,
    entityType: "product",
    entityId: id,
  });
  await markProductCataloguesStale([id], [product.categoryId, ...product.extraCategoryIds]);
  refresh(id);
  return { message: status === "active" ? `${product.name} is now visible.` : `${product.name} is now hidden.` };
}

export async function setProductOutOfStock(formData: FormData) {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  const id = String(formData.get("id") ?? "");
  const outOfStockValue = String(formData.get("outOfStock") ?? "");
  const product = await getProduct(id);
  if (!product || !["0", "1"].includes(outOfStockValue)) {
    return { error: "That product could not be updated." };
  }
  const outOfStock = outOfStockValue === "1";
  const publishing = !outOfStock && product.status === "active" && !product.launchedAt;
  const now = new Date();
  await db
    .update(products)
    .set({
      outOfStock,
      updatedAt: now,
      ...(publishing ? { launchedAt: now } : {}),
    })
    .where(eq(products.id, id));
  if (publishing) {
    const saved = await getProduct(id);
    if (saved) await announceProductLaunch(saved);
  }
  await db.insert(activityLogs).values({
    title: `${session.name} marked ${product.name} ${outOfStock ? "out of stock" : "in stock"}`,
    entityType: "product",
    entityId: id,
  });
  await markProductCataloguesStale([id], [product.categoryId, ...product.extraCategoryIds]);
  refresh(id);
  return { message: outOfStock ? `${product.name} marked out of stock.` : `${product.name} marked in stock.` };
}

async function syncProductCategories(
  productId: string,
  primaryCategoryId: string,
  primarySubcategoryId: string | null,
  extraCategoryIds: string[],
) {
  const uniqueExtra = [...new Set(extraCategoryIds)].filter((id) => id !== primaryCategoryId);
  await db.delete(productCategories).where(eq(productCategories.productId, productId));
  await db.insert(productCategories).values([
    {
      productId,
      categoryId: primaryCategoryId,
      subcategoryId: primarySubcategoryId,
      isPrimary: true,
    },
    ...uniqueExtra.map((categoryId) => ({
      productId,
      categoryId,
      subcategoryId: null as string | null,
      isPrimary: false,
    })),
  ]);
}

async function discardProduct(productId: string) {
  const images = await db
    .select({ url: productImages.url, objectKey: productImages.objectKey })
    .from(productImages)
    .where(eq(productImages.productId, productId));
  await Promise.all(images.map((image) => removeStoredImage(image.url, image.objectKey)));
  await db.delete(productCategories).where(eq(productCategories.productId, productId));
  await db.delete(products).where(eq(products.id, productId));
}

export async function bulkProducts(formData: FormData) {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  const ids = [...new Set(formData.getAll("ids").map((value) => String(value)).filter(Boolean))];
  const action = String(formData.get("bulk") ?? "");
  if (ids.length === 0) return { error: "Select at least one product." };
  const linked = await db
    .select({
      id: products.id,
      status: products.status,
      outOfStock: products.outOfStock,
      launchedAt: products.launchedAt,
      categoryId: products.categoryId,
    })
    .from(products)
    .where(inArray(products.id, ids));

  if (action === "delete") {
    return { error: "Bulk delete is not available. Delete products one at a time." };
  } else if (action === "out-of-stock" || action === "in-stock") {
    const now = new Date();
    const markingInStock = action === "in-stock";
    await db
      .update(products)
      .set({ outOfStock: !markingInStock, updatedAt: now })
      .where(inArray(products.id, ids));
    if (markingInStock) {
      const firstLaunch = linked.filter((row) => row.status === "active" && row.outOfStock && !row.launchedAt);
      if (firstLaunch.length > 0) {
        await db
          .update(products)
          .set({ launchedAt: now })
          .where(inArray(products.id, firstLaunch.map((row) => row.id)));
        await Promise.all(
          firstLaunch.map(async (row) => {
            const saved = await getProduct(row.id);
            if (saved) await announceProductLaunch(saved);
          }),
        );
      }
    }
  } else if (action === "active" || action === "inactive" || action === "hidden") {
    const now = new Date();
    const firstLaunch =
      action === "active" ? linked.filter((row) => row.status !== "active" && !row.outOfStock && !row.launchedAt) : [];
    await db
      .update(products)
      .set({ status: action, updatedAt: now })
      .where(inArray(products.id, ids));
    if (firstLaunch.length > 0) {
      await db
        .update(products)
        .set({ launchedAt: now })
        .where(inArray(products.id, firstLaunch.map((row) => row.id)));
      await Promise.all(
        firstLaunch.map(async (row) => {
          const saved = await getProduct(row.id);
          if (saved) await announceProductLaunch(saved);
        }),
      );
    }
  } else {
    return { error: "Choose an action for the selected products." };
  }

  await db.insert(activityLogs).values({
    title: `${session.name} set ${action} on ${ids.length} products`,
    entityType: "product",
    entityId: ids[0],
  });
  await markProductCataloguesStale(linked.map((row) => row.id));
  refresh();
  const noun = ids.length === 1 ? "product" : "products";
  if (action === "active") return { message: `Marked ${ids.length} ${noun} active.` };
  if (action === "hidden") return { message: `Hid ${ids.length} ${noun}.` };
  if (action === "out-of-stock") return { message: `Marked ${ids.length} ${noun} out of stock.` };
  if (action === "in-stock") return { message: `Marked ${ids.length} ${noun} in stock.` };
  return { message: `Marked ${ids.length} ${noun} inactive.` };
}

export async function deleteProduct(formData: FormData) {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  const id = String(formData.get("id") ?? "");
  const product = await getProduct(id);
  if (!product) {
    await flash("error", "That product is no longer available.");
    redirect("/admin/products");
  }
  await markProductCataloguesStale([id], [product.categoryId, ...product.extraCategoryIds]);
  await discardProduct(id);
  await removeLaunchNotices([id]);
  await db.insert(activityLogs).values({
    title: `${session.name} deleted product ${product.name}`,
    entityType: "product",
    entityId: id,
  });
  refresh(id);
  const message = `${product.name} deleted.`;
  if (formData.get("stay") === "1") return { message };
  await flash("success", message);
  redirect("/admin/products");
}
