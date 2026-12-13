"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useActionState } from "react";
import { ActionForm, CheckField, FieldIssue, FieldTip, FormBanner, FormField, RequiredMark } from "@/components/action-form";
import { NumberInput } from "@/components/number-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { GalleryPicker, type GalleryPick } from "@/components/admin/gallery-picker";
import { ImageDropzone } from "@/components/admin/image-dropzone";
import { saveProduct } from "@/lib/actions/products";
import { buildEffectiveVariantFields, groupVariantFields } from "@/lib/catalogue/variant-fields";
import { discountedPrice, moneyAmount, pricingFieldHelp } from "@/lib/pricing";
import { validateImageFile } from "@/lib/storage/upload-limits";
import type { CategoryField, FieldType } from "@/lib/categories/field-schemas";

const columnKeys = new Set([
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
]);

type FormCategory = {
  id: string;
  name: string;
  status: string;
  fields: CategoryField[];
  variantFields: CategoryField[];
  subcategories: {
    id: string;
    name: string;
    status: string;
    fields: CategoryField[];
    variantFields: CategoryField[];
  }[];
};

export type FormVariant = {
  id?: string;
  clientKey?: string;
  values: Record<string, string>;
  copy: Record<string, boolean>;
  edited?: Record<string, boolean>;
  imageUrl?: string | null;
  images?: { id: string; url: string; isPrimary: boolean }[];
  newPrimary?: boolean;
  stagedFileCount?: number;
  hasImage?: boolean;
};

export function ProductForm({
  categories,
  brands,
  product,
  galleryAssets = [],
}: {
  categories: FormCategory[];
  brands: { id: string; name: string }[];
  galleryAssets?: GalleryPick[];
  product?: {
    id: string;
    categoryId: string;
    subcategoryId: string | null;
    brandId: string | null;
    name: string;
    sku: string | null;
    productCode?: string | null;
    mrp: string;
    price: string;
    contractorPrice?: string | null;
    consumerPrice?: string | null;
    contractorDiscount: string | null;
    consumerDiscount: string | null;
    points: number | null;
    description: string | null;
    attributesText?: string | null;
    status: string;
    outOfStock?: boolean;
    attributes: Record<string, string>;
    customVariantFields?: CategoryField[];
    extraCategoryIds?: string[];
    images: { id: string; url: string; isPrimary: boolean }[];
    variants: FormVariant[];
  };
}) {
  const formId = useId();
  const imageFocus = useRef<{ id: string; action: "up" | "down" | "remove" | "picker" } | null>(null);
  const variantFocus = useRef<number | "add" | null>(null);
  const [state, action, pending] = useActionState(saveProduct, null);
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? "");
  const [subcategoryId, setSubcategoryId] = useState(product?.subcategoryId ?? "");
  const [extraCategoryIds, setExtraCategoryIds] = useState<string[]>(product?.extraCategoryIds ?? []);
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [productCode, setProductCode] = useState(product?.productCode ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [mrp, setMrp] = useState(product?.mrp ?? "");
  const [price, setPrice] = useState(product?.price ?? "");
  const [contractorPrice, setContractorPrice] = useState(product?.contractorPrice ?? "");
  const [consumerPrice, setConsumerPrice] = useState(product?.consumerPrice ?? "");
  const [contractorDiscount, setContractorDiscount] = useState(product?.contractorDiscount ?? "");
  const [consumerDiscount, setConsumerDiscount] = useState(product?.consumerDiscount ?? "");
  const [points, setPoints] = useState(String(product?.points ?? 0));
  const [attributes, setAttributes] = useState<Record<string, string>>(product?.attributes ?? {});
  const [images, setImages] = useState(product?.images ?? []);
  const [variants, setVariants] = useState<FormVariant[]>(product?.variants ?? []);
  const [customVariantFields, setCustomVariantFields] = useState<CategoryField[]>(
    product?.customVariantFields ?? [],
  );
  const [showAddField, setShowAddField] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<Exclude<FieldType, "image">>("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldError, setNewFieldError] = useState<string | null>(null);

  const category = useMemo(
    () => categories.find((item) => item.id === categoryId) ?? categories[0],
    [categories, categoryId],
  );
  const subcategoryOptions = useMemo(() => {
    const items = category?.subcategories ?? [];
    return items.filter(
      (item) => item.status === "active" || item.id === product?.subcategoryId,
    );
  }, [category?.subcategories, product?.subcategoryId]);
  const activeSubcategory = useMemo(
    () => subcategoryOptions.find((item) => item.id === subcategoryId) ?? null,
    [subcategoryId, subcategoryOptions],
  );
  const schemaFields = useMemo(
    () => (activeSubcategory?.fields?.length ? activeSubcategory.fields : category?.fields ?? []),
    [activeSubcategory, category],
  );
  const schemaVariantFields = useMemo(
    () => (activeSubcategory?.variantFields?.length ? activeSubcategory.variantFields : category?.variantFields ?? []),
    [activeSubcategory, category],
  );
  const effectiveVariantFields = useMemo(
    () => buildEffectiveVariantFields(schemaFields, schemaVariantFields, customVariantFields),
    [schemaFields, schemaVariantFields, customVariantFields],
  );
  const extraFields = schemaFields.filter((field) => !columnKeys.has(field.key) && field.type !== "image");
  const groups = groupFields(extraFields);
  const variantFieldGroups = useMemo(() => groupVariantFields(effectiveVariantFields), [effectiveVariantFields]);

  useEffect(() => {
    const pendingFocus = imageFocus.current;
    if (!pendingFocus) return;
    imageFocus.current = null;
    if (pendingFocus.action === "picker" || !pendingFocus.id) {
      document.getElementById(`${formId}-images`)?.focus();
      return;
    }
    const card = document.querySelector<HTMLElement>(`[data-image-id="${cssEscape(pendingFocus.id)}"]`);
    if (!card) {
      document.getElementById(`${formId}-images`)?.focus();
      return;
    }
    if (pendingFocus.action === "remove") {
      card.querySelector<HTMLElement>('[data-image-action="remove"]')?.focus();
      return;
    }
    const preferred = card.querySelector<HTMLElement>(`[data-image-action="${pendingFocus.action}"]:not(:disabled)`);
    const fallback = card.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled)");
    (preferred ?? fallback)?.focus();
  }, [images, formId]);

  useEffect(() => {
    const pendingFocus = variantFocus.current;
    if (pendingFocus === null) return;
    variantFocus.current = null;
    if (pendingFocus === "add") {
      document.getElementById(`${formId}-add-variant`)?.focus();
      return;
    }
    focusFirst(document.getElementById(`${formId}-variant-${pendingFocus}`));
  }, [variants, formId]);

  if (!category) {
    return <p className="text-sm text-muted-foreground">Create an active category before adding a product.</p>;
  }

  const brandField = schemaFields.find((field) => field.key === "brand");
  const priceField = schemaFields.find((field) => field.key === "price");
  const contractorField = schemaFields.find((field) => field.key === "contractorDiscount");
  const consumerField = schemaFields.find((field) => field.key === "consumerDiscount");

  function parentValue(key: string) {
    if (key === "name") return name;
    if (key === "sku") return sku;
    if (key === "productCode") return productCode;
    if (key === "mrp") return mrp;
    if (key === "price") return price;
    if (key === "contractorPrice") {
      if (contractorPrice.trim()) return contractorPrice;
      const tradeNum = moneyAmount(price);
      if (tradeNum == null) return "";
      const discNum = moneyAmount(contractorDiscount) ?? 0;
      return String(discountedPrice(tradeNum, discNum));
    }
    if (key === "consumerPrice") {
      if (consumerPrice.trim()) return consumerPrice;
      const mrpNum = moneyAmount(mrp);
      if (mrpNum == null) return "";
      const discNum = moneyAmount(consumerDiscount) ?? 0;
      return String(discountedPrice(mrpNum, discNum));
    }
    if (key === "contractorDiscount") return contractorDiscount;
    if (key === "consumerDiscount") return consumerDiscount;
    if (key === "points") return points;
    return attributes[key] ?? "";
  }

  function effectiveVariantValue(variant: FormVariant, key: string): string {
    if (variant.copy[key]) return parentValue(key);
    if (variant.edited?.[key]) return variant.values[key] ?? "";
    if (variant.id && key in variant.values && variant.values[key] !== "") {
      return variant.values[key];
    }
    if (
      key === "contractorPrice" &&
      (variant.edited?.price || variant.edited?.contractorDiscount)
    ) {
      const tradeNum = moneyAmount(effectiveVariantValue(variant, "price"));
      if (tradeNum != null) {
        const discNum = moneyAmount(effectiveVariantValue(variant, "contractorDiscount")) ?? 0;
        return String(discountedPrice(tradeNum, discNum));
      }
    }
    if (
      key === "consumerPrice" &&
      (variant.edited?.mrp || variant.edited?.consumerDiscount)
    ) {
      const mrpNum = moneyAmount(effectiveVariantValue(variant, "mrp"));
      if (mrpNum != null) {
        const discNum = moneyAmount(effectiveVariantValue(variant, "consumerDiscount")) ?? 0;
        return String(discountedPrice(mrpNum, discNum));
      }
    }
    return parentValue(key);
  }

  const variantPayload = variants.map((variant) => {
    const existingImages = (variant.images ?? []).map((image, imageIndex) => ({
      id: image.id,
      isPrimary: image.isPrimary,
      sortOrder: imageIndex,
    }));
    return {
      id: variant.id,
      hasImage: existingImages.length > 0 || (variant.stagedFileCount ?? 0) > 0 || Boolean(variant.hasImage ?? variant.imageUrl),
      existingImages,
      newPrimary: Boolean(variant.newPrimary),
      copy: variant.copy,
      values: Object.fromEntries(
        effectiveVariantFields
          .filter((field) => field.type !== "image")
          .map((field) => [field.key, effectiveVariantValue(variant, field.key)]),
      ),
    };
  });

  return (
    <ActionForm action={action} state={state} autoComplete="off" className="space-y-5">
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <input type="hidden" name="attributes" value={JSON.stringify(attributes)} />
      <input type="hidden" name="customVariantFields" value={JSON.stringify(customVariantFields)} />
      <input type="hidden" name="variants" value={JSON.stringify(variantPayload)} />
      <input type="hidden" name="existingImages" value={JSON.stringify(images.map((image, index) => ({ ...image, sortOrder: index })))} />
      <FormBanner state={state} />

      <section aria-labelledby={`${formId}-info`} className="pvrd-card space-y-4 p-4 sm:p-5">
        <h2 id={`${formId}-info`} className="font-heading text-base font-semibold">Product information</h2>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <FormField label="Category" name="categoryId" state={state}>
            <select
              name="categoryId"
              value={categoryId}
              onChange={(event) => {
                const next = event.target.value;
                setCategoryId(next);
                setSubcategoryId(next === product?.categoryId ? product.subcategoryId ?? "" : "");
                if (product && next === product.categoryId) {
                  setVariants(product.variants);
                }
              }}
              className="pvrd-select h-9 px-3"
            >
              {categories.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </FormField>
          <FormField
            label="Subcategory"
            name="subcategoryId"
            state={state}
            hint={subcategoryOptions.length ? "Optional. Leave blank to keep the product only under the category." : "Add subcategories on the category page first."}
          >
            <select
              name="subcategoryId"
              value={subcategoryId}
              onChange={(event) => {
                const next = event.target.value;
                setSubcategoryId(next);
                if (product && next === (product.subcategoryId ?? "")) {
                  setVariants(product.variants);
                }
              }}
              className="pvrd-select h-9 px-3"
              disabled={subcategoryOptions.length === 0}
            >
              <option value="">No subcategory</option>
              {subcategoryOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}{item.status !== "active" ? " (hidden)" : ""}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Brand" name="brandId" state={state} required={brandField?.required !== false}>
            <select name="brandId" defaultValue={product?.brandId ?? ""} className="pvrd-select h-9 px-3">
              <option value="">Select brand</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>{brand.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Name" name="name" state={state} required>
            <Input name="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={255} />
          </FormField>
          <FormField label="SKU" name="sku" state={state} hint="Independent of Product Code.">
            <Input name="sku" value={sku} onChange={(event) => setSku(event.target.value)} maxLength={64} />
          </FormField>
          <FormField label="Product Code" name="productCode" state={state} hint="Separate from SKU. Used in search.">
            <Input
              name="productCode"
              value={productCode}
              onChange={(event) => setProductCode(event.target.value)}
              maxLength={64}
            />
          </FormField>
          <FormField label="Status" name="status">
            <select name="status" defaultValue={product?.status ?? "active"} className="pvrd-select h-9 px-3">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="hidden">Hidden</option>
            </select>
          </FormField>
          <div className="grid gap-1.5">
            <p className="text-sm font-medium text-primary">Stock</p>
            <CheckField name="outOfStock" value="1" defaultChecked={Boolean(product?.outOfStock)}>
              Out of stock
            </CheckField>
            <p className="text-xs text-muted-foreground">
              Keeps the product listed. Customers cannot add it to a quotation.
            </p>
          </div>
        </div>
        <FormField
          label="Also show in categories"
          name="extraCategoryIds"
          state={state}
          hint="One product record; appears in every selected category."
        >
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories
              .filter((item) => item.id !== categoryId)
              .map((item) => {
                const checked = extraCategoryIds.includes(item.id);
                return (
                  <label key={item.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="extraCategoryIds"
                      value={item.id}
                      checked={checked}
                      onChange={(event) => {
                        setExtraCategoryIds((current) =>
                          event.target.checked
                            ? [...current, item.id]
                            : current.filter((id) => id !== item.id),
                        );
                      }}
                      className="pvrd-checkbox"
                    />
                    <span className="truncate">{item.name}</span>
                  </label>
                );
              })}
          </div>
        </FormField>
        {groups.map((group) => (
          <div key={group.name || "details"} className="space-y-3">
            {group.name ? <h3 className="text-sm font-semibold">{group.name}</h3> : null}
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.fields.map((field) => (
                <SpecField
                  key={field.key}
                  field={field}
                  value={attributes[field.key] ?? ""}
                  invalid={state?.field === field.key}
                  message={state?.field === field.key ? state.error : undefined}
                  onChange={(value) => setAttributes((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </div>
          </div>
        ))}
        <FormField
          label="Description"
          name="description"
          state={state}
          hint="Enter adds a new line. Press Ctrl+Enter or ⌘+Enter to save."
        >
          <Textarea
            name="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={2000}
          />
        </FormField>
        <FormField
          label="Attributes"
          name="attributesText"
          state={state}
          hint='Separate entries with comma + space (", "). Stored as individual tokens for search; not shown on storefront.'
        >
          <Textarea
            name="attributesText"
            defaultValue={product?.attributesText ?? ""}
            maxLength={4000}
            placeholder="Mortise handle, Door lock, Interlock, lock, automatic lock"
          />
        </FormField>
      </section>

      <section aria-labelledby={`${formId}-pricing`} className="pvrd-card space-y-4 p-4 sm:p-5">
        <div className="space-y-1">
          <h2 id={`${formId}-pricing`} className="font-heading text-base font-semibold">Pricing and points</h2>
          <p className="text-sm text-muted-foreground">
            Edit MRP, Trade, Contractor and Consumer prices independently. Discount % fields round the resulting price to whole rupees when an absolute price is left blank.
          </p>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label={pricingFieldHelp.mrp.label} name="mrp" state={state} required tooltip={pricingFieldHelp.mrp.tooltip}>
            <NumberInput name="mrp" min={0} max={9999999999.99} step="0.01" value={mrp} onChange={(event) => setMrp(event.target.value)} />
          </FormField>
          {priceField ? (
            <FormField label={pricingFieldHelp.price.label} name="price" state={state} required={priceField.required} tooltip={pricingFieldHelp.price.tooltip}>
              <NumberInput name="price" min={0} max={9999999999.99} step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} />
            </FormField>
          ) : null}
          <FormField label={pricingFieldHelp.contractorPrice.label} name="contractorPrice" state={state} tooltip={pricingFieldHelp.contractorPrice.tooltip}>
            <NumberInput name="contractorPrice" min={0} max={9999999999.99} step="1" value={contractorPrice} onChange={(event) => setContractorPrice(event.target.value)} />
          </FormField>
          <FormField label={pricingFieldHelp.consumerPrice.label} name="consumerPrice" state={state} tooltip={pricingFieldHelp.consumerPrice.tooltip}>
            <NumberInput name="consumerPrice" min={0} max={9999999999.99} step="1" value={consumerPrice} onChange={(event) => setConsumerPrice(event.target.value)} />
          </FormField>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {contractorField ? (
            <FormField label={contractorField.label} name="contractorDiscount" state={state} required={contractorField.required}>
              <NumberInput name="contractorDiscount" min={0} max={999.99} step="0.01" value={contractorDiscount} onChange={(event) => setContractorDiscount(event.target.value)} />
            </FormField>
          ) : null}
          {consumerField ? (
            <FormField label={consumerField.label} name="consumerDiscount" state={state} required={consumerField.required}>
              <NumberInput name="consumerDiscount" min={0} max={999.99} step="0.01" value={consumerDiscount} onChange={(event) => setConsumerDiscount(event.target.value)} />
            </FormField>
          ) : null}
          <FormField label="Points" name="points" state={state} tooltip="Product-wise loyalty points for eligible purchases.">
            <NumberInput name="points" integer min={0} max={1000000} step={1} value={points} onChange={(event) => setPoints(event.target.value)} />
          </FormField>
        </div>
      </section>

      <section aria-labelledby={`${formId}-images-heading`} className="pvrd-card space-y-4 p-4 sm:p-5">
        <h2 id={`${formId}-images-heading`} className="font-heading text-base font-semibold">Images</h2>
        {images.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Arrow keys move between Primary choices. Alt+Up or Alt+Down moves the image you are on.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3" onKeyDown={onImageKeyDown}>
          {images.map((image, index) => (
            <div key={image.id} data-image-card="" data-image-id={image.id} data-image-index={index} className="w-28 space-y-2">
              <img src={image.url} alt="" className="h-20 w-full rounded-lg border border-border object-cover" />
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="radio"
                  name="primaryImage"
                  value={image.id}
                  className="pvrd-radio"
                  checked={image.isPrimary}
                  onChange={() => setImages((current) => current.map((item, itemIndex) => ({ ...item, isPrimary: itemIndex === index })))}
                />
                Primary
              </label>
              <div className="flex gap-1">
                <Button type="button" variant="outline" size="sm" data-image-action="up" aria-label={`Move image ${index + 1} up`} onClick={() => moveImage(index, -1)} disabled={index === 0}>Up</Button>
                <Button type="button" variant="outline" size="sm" data-image-action="down" aria-label={`Move image ${index + 1} down`} onClick={() => moveImage(index, 1)} disabled={index === images.length - 1}>Down</Button>
                <Button type="button" variant="outline" size="sm" data-image-action="remove" aria-label={`Remove image ${index + 1}`} onClick={() => removeImage(image.id)}>Remove</Button>
              </div>
            </div>
          ))}
        </div>
        <ImageDropzone id={`${formId}-images`} name="images" multiple required={!product && images.length === 0} invalid={state?.field === "images"} label={product ? "Add images" : "Product images"} />
        <GalleryPicker
          assets={galleryAssets}
          onPick={(asset) => {
            setImages((current) => {
              if (current.some((item) => item.url === asset.url)) return current;
              return [...current, { id: `gallery:${asset.id}`, url: asset.url, isPrimary: current.length === 0 }];
            });
          }}
        />
        <FieldIssue state={state} name="images" />
        <CheckField name="newPrimary">Use the first new upload as the primary image</CheckField>
      </section>

      <section aria-labelledby={`${formId}-variants`} className="pvrd-card space-y-4 border-primary/20 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={`${formId}-variants`} className="font-heading text-base font-semibold">
                Variants
              </h2>
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                {variants.length} {variants.length === 1 ? "variant" : "variants"}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              This product stays in the catalogue as its own card. Each variant is an extra card with its own name, price, and image. Click + Add variant to open a pre-populated form with this product&apos;s name, finish, size, 4 required pricing tiers (MRP, Trade, Contractor, Consumer), SKU, and specifications. Description and Attributes stay shared on the product.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setNewFieldError(null);
                setShowAddField((current) => !current);
              }}
            >
              {showAddField ? "Close add field" : "+ Add field"}
            </Button>
            <Button id={`${formId}-add-variant`} type="button" onClick={addVariant}>
              + Add variant
            </Button>
          </div>
        </div>
        <FieldIssue state={state} name="variants" />

        {showAddField ? (
          <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.03] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-heading text-sm font-semibold text-primary">Add custom variant field</p>
                <p className="text-xs text-muted-foreground">
                  Adds an extra input directly to every variant on this product without leaving this page.
                </p>
              </div>
              <Link
                href={`/admin/categories/${category.id}`}
                className="text-xs font-medium text-primary underline-offset-2 hover:underline"
              >
                Manage category fields →
              </Link>
            </div>
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto_auto]">
              <Input
                value={newFieldLabel}
                aria-label="Custom variant field label"
                placeholder="Field label (e.g. Bore Size, Wattage)"
                onChange={(event) => {
                  setNewFieldLabel(event.target.value);
                  if (newFieldError) setNewFieldError(null);
                }}
              />
              <select
                value={newFieldType}
                aria-label="Custom variant field type"
                onChange={(event) => setNewFieldType(event.target.value as Exclude<FieldType, "image">)}
                className="pvrd-select h-9 px-3"
              >
                <option value="text">text</option>
                <option value="number">number</option>
                <option value="select">select</option>
                <option value="textarea">textarea</option>
                <option value="checkbox">checkbox</option>
              </select>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  className="pvrd-check"
                  checked={newFieldRequired}
                  onChange={(event) => setNewFieldRequired(event.target.checked)}
                />
                Required
              </label>
              <Button type="button" onClick={addCustomVariantField}>
                Save field
              </Button>
            </div>
            {newFieldType === "select" ? (
              <Input
                value={newFieldOptions}
                aria-label="Custom variant field options"
                placeholder="Dropdown options, separated by commas"
                onChange={(event) => setNewFieldOptions(event.target.value)}
              />
            ) : null}
            {newFieldError ? (
              <p role="alert" className="text-sm text-destructive">
                {newFieldError}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            Need an extra field just for these variants? Click <strong>Add field</strong> above, or manage shared category defaults on{" "}
            <Link href={`/admin/categories/${category.id}`} className="font-medium text-primary underline-offset-2 hover:underline">
              {category.name}
            </Link>
            .
          </p>
        )}

        {customVariantFields.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/15 bg-primary/[0.02] px-3 py-2">
            <span className="text-xs font-medium text-primary">Custom variant fields:</span>
            {customVariantFields.map((field) => (
              <span
                key={field.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-background px-2.5 py-0.5 text-xs font-medium text-primary"
              >
                {field.label}
                <span className="text-[10px] text-muted-foreground">({field.type})</span>
                <button
                  type="button"
                  aria-label={`Remove custom field ${field.label}`}
                  onClick={() => removeCustomVariantField(field.key)}
                  className="ml-0.5 rounded-full px-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {variants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-primary/25 bg-primary/[0.02] px-4 py-8 text-center">
            <p className="font-heading text-sm font-semibold text-primary">No variants yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              This product is already listed on its own. Add a variant when a finish, size, or other option should appear as an extra card.
            </p>
            <Button type="button" className="mt-4" onClick={addVariant}>
              Add variant
            </Button>
          </div>
        ) : null}

        {variants.map((variant, index) => {
          const effectiveValue = (key: string) => effectiveVariantValue(variant, key);
          const customizedCount = effectiveVariantFields.filter((field) => {
            if (field.type === "image") {
              return Boolean((variant.images?.length ?? 0) > 0 || (variant.stagedFileCount ?? 0) > 0 || variant.imageUrl);
            }
            if (variant.copy[field.key]) return false;
            return effectiveValue(field.key).trim() !== parentValue(field.key).trim();
          }).length;
          const variantTitle =
            effectiveValue("name") ||
            [effectiveValue("modelNumber") || effectiveValue("model"), effectiveValue("finish"), effectiveValue("size")]
              .filter(Boolean)
              .join(" · ") ||
            `Variant ${index + 1}`;
          const variantMrp = effectiveValue("mrp");
          const variantTrade = effectiveValue("price");
          const variantSku = effectiveValue("sku");

          return (
            <article
              id={`${formId}-variant-${index}`}
              key={variant.id ?? variant.clientKey ?? `new-${index}`}
              className="min-w-0 overflow-hidden rounded-xl border border-primary/25 border-l-4 border-l-primary bg-primary/[0.02] shadow-sm"
              aria-label={`Variant ${index + 1}`}
            >
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/15 bg-primary/[0.06] px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-white uppercase">
                      Variant {index + 1}
                    </span>
                    <span className="rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-primary">
                      {customizedCount === 0
                        ? "Pre-filled from product"
                        : `${customizedCount} field${customizedCount === 1 ? "" : "s"} customized`}
                    </span>
                    {variantSku ? (
                      <span className="text-xs text-muted-foreground">SKU: {variantSku}</span>
                    ) : null}
                    {variantMrp ? (
                      <span className="text-xs font-medium text-primary">MRP ₹{variantMrp}</span>
                    ) : null}
                    {variantTrade ? (
                      <span className="text-xs text-muted-foreground">Trade ₹{variantTrade}</span>
                    ) : null}
                  </div>
                  <p className="truncate font-heading text-sm font-semibold text-primary">{variantTitle}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => resetVariantToParent(index)}
                  >
                    Reset to product
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Remove variant ${index + 1}`}
                    onClick={() => removeVariant(index)}
                  >
                    Remove
                  </Button>
                </div>
              </header>

              <div className="space-y-5 p-4">
                {variantFieldGroups.map((group) => (
                  <div key={group.id} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-primary uppercase">
                        {group.label}
                      </span>
                      <span className="h-px flex-1 bg-border/80" aria-hidden />
                    </div>
                    <div
                      className={
                        group.id === "image"
                          ? "grid gap-3"
                          : "grid min-w-0 gap-3 sm:grid-cols-2"
                      }
                    >
                      {group.fields.map((field) => {
                        if (field.type === "image") {
                          const variantImages = variant.images ?? [];
                          return (
                            <VariantImageField
                              key={field.key}
                              index={index}
                              field={field}
                              images={variantImages}
                              newPrimary={Boolean(variant.newPrimary)}
                              onSetPrimary={(imageId) =>
                                patchVariant(index, {
                                  images: variantImages.map((img) => ({ ...img, isPrimary: img.id === imageId })),
                                })
                              }
                              onMoveImage={(imgIndex, direction) => {
                                const target = imgIndex + direction;
                                if (target < 0 || target >= variantImages.length) return;
                                const next = [...variantImages];
                                [next[imgIndex], next[target]] = [next[target], next[imgIndex]];
                                patchVariant(index, { images: next });
                              }}
                              onRemoveSavedImage={(imageId) => {
                                const next = variantImages.filter((img) => img.id !== imageId);
                                if (next.length > 0 && !next.some((img) => img.isPrimary)) {
                                  next[0] = { ...next[0], isPrimary: true };
                                }
                                patchVariant(index, {
                                  images: next,
                                  imageUrl: next.find((img) => img.isPrimary)?.url ?? next[0]?.url ?? null,
                                  hasImage: next.length > 0 || (variant.stagedFileCount ?? 0) > 0,
                                });
                              }}
                              onStagedChange={(count) =>
                                patchVariant(index, {
                                  stagedFileCount: count,
                                  hasImage: variantImages.length > 0 || count > 0,
                                })
                              }
                              onToggleNewPrimary={(checked) => patchVariant(index, { newPrimary: checked })}
                            />
                          );
                        }
                        const isLinked = Boolean(variant.copy[field.key]);
                        const currentVal = effectiveValue(field.key);
                        const isModified = !isLinked && currentVal.trim() !== parentValue(field.key).trim();
                        const labeledField = withPricingLabel(field);

                        return (
                          <div
                            key={field.key}
                            className={`grid gap-2 rounded-lg border p-3 transition-colors ${
                              field.type === "textarea" ? "sm:col-span-2" : ""
                            } ${
                              isModified
                                ? "border-primary/40 bg-background ring-1 ring-primary/15"
                                : "border-border/70 bg-background/90"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                                Variant · {labeledField.label}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  isLinked
                                    ? "bg-muted text-muted-foreground"
                                    : isModified
                                      ? "bg-primary text-white"
                                      : "bg-primary/10 text-primary"
                                }`}
                              >
                                {isLinked ? "Linked to product" : isModified ? "Modified" : "Prefilled"}
                              </span>
                            </div>
                            <SpecField
                              field={labeledField}
                              tooltip={pricingTooltip(field)}
                              trackField={false}
                              value={currentVal}
                              disabled={isLinked}
                              onChange={(value) =>
                                patchVariant(index, {
                                  values: { ...variant.values, [field.key]: value },
                                  edited: { ...(variant.edited ?? {}), [field.key]: true },
                                })
                              }
                            />
                            <CheckField
                              checked={isLinked}
                              onChange={(event) => {
                                const checked = event.target.checked;
                                patchVariant(index, {
                                  copy: { ...variant.copy, [field.key]: checked },
                                  edited: checked
                                    ? variant.edited
                                    : { ...(variant.edited ?? {}), [field.key]: true },
                                  values: checked
                                    ? variant.values
                                    : {
                                        ...variant.values,
                                        [field.key]: effectiveValue(field.key) || parentValue(field.key),
                                      },
                                });
                              }}
                            >
                              Keep synced with product {labeledField.label.toLowerCase()}
                            </CheckField>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          );
        })}

        {variants.length > 0 ? (
          <div className="flex flex-wrap justify-start gap-2">
            <Button type="button" variant="outline" onClick={addVariant}>
              + Add another variant
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setNewFieldError(null);
                setShowAddField(true);
                document.getElementById(`${formId}-variants`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              + Add field
            </Button>
          </div>
        ) : null}
      </section>

      <div className="flex justify-end gap-2">
        <Button variant="outline" render={<Link href="/admin/products" />}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save product"}</Button>
      </div>
    </ActionForm>
  );

  function onImageKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    const card = (event.target as HTMLElement).closest("[data-image-index]");
    if (!card) return;
    const index = Number(card.getAttribute("data-image-index"));
    if (Number.isNaN(index)) return;
    event.preventDefault();
    moveImage(index, event.key === "ArrowUp" ? -1 : 1);
  }

  function moveImage(index: number, direction: -1 | 1) {
    const id = images[index]?.id;
    const target = index + direction;
    if (!id || target < 0 || target >= images.length) return;
    imageFocus.current = { id, action: direction < 0 ? "up" : "down" };
    setImages((current) => {
      const next = [...current];
      const nextTarget = index + direction;
      if (nextTarget < 0 || nextTarget >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeImage(id: string) {
    const index = images.findIndex((image) => image.id === id);
    const neighbor = images[index + 1] ?? images[index - 1];
    imageFocus.current = neighbor ? { id: neighbor.id, action: "remove" } : { id: "", action: "picker" };
    setImages((current) => current.filter((image) => image.id !== id));
  }

  function addVariant() {
    variantFocus.current = variants.length;
    setVariants((current) => [...current, blankVariant(effectiveVariantFields, parentValue)]);
  }

  function resetVariantToParent(index: number) {
    const fresh = blankVariant(effectiveVariantFields, parentValue);
    setVariants((current) =>
      current.map((variant, itemIndex) =>
        itemIndex === index ? { ...variant, values: fresh.values, copy: {}, edited: {} } : variant,
      ),
    );
  }

  function addCustomVariantField() {
    const label = newFieldLabel.trim();
    if (!label) {
      setNewFieldError("Enter a field label before adding it.");
      return;
    }
    const existingKeys = new Set(effectiveVariantFields.map((field) => field.key));
    const key = uniqueVariantFieldKey(label, existingKeys);
    const options =
      newFieldType === "select"
        ? newFieldOptions
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
        : undefined;
    const nextField: CategoryField = {
      key,
      label,
      type: newFieldType,
      required: newFieldRequired,
      ...(options?.length ? { options } : {}),
    };
    setCustomVariantFields((current) => [...current, nextField]);
    setNewFieldLabel("");
    setNewFieldOptions("");
    setNewFieldRequired(false);
    setNewFieldError(null);
    setShowAddField(false);
  }

  function removeCustomVariantField(key: string) {
    setCustomVariantFields((current) => current.filter((field) => field.key !== key));
  }

  function removeVariant(index: number) {
    variantFocus.current = variants.length === 1 ? "add" : index < variants.length - 1 ? index : index - 1;
    setVariants((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function patchVariant(index: number, patch: Partial<FormVariant>) {
    setVariants((current) => current.map((variant, itemIndex) => (itemIndex === index ? { ...variant, ...patch } : variant)));
  }
}

function withPricingLabel(field: CategoryField) {
  if (
    field.key !== "mrp" &&
    field.key !== "price" &&
    field.key !== "contractorPrice" &&
    field.key !== "consumerPrice"
  ) {
    return field;
  }
  return { ...field, label: pricingFieldHelp[field.key].label };
}

function pricingTooltip(field: CategoryField) {
  if (
    field.key !== "mrp" &&
    field.key !== "price" &&
    field.key !== "contractorPrice" &&
    field.key !== "consumerPrice"
  ) {
    return undefined;
  }
  return pricingFieldHelp[field.key].tooltip;
}

function groupFields(fields: CategoryField[]) {
  const groups: { name: string; fields: CategoryField[] }[] = [];
  for (const field of fields) {
    const name = field.group ?? "";
    const group = groups.find((item) => item.name === name);
    if (group) group.fields.push(field);
    else groups.push({ name, fields: [field] });
  }
  return groups;
}

function SpecField({
  field,
  value,
  onChange,
  disabled = false,
  invalid = false,
  message,
  trackField = true,
  tooltip,
}: {
  field: CategoryField;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  message?: string;
  trackField?: boolean;
  tooltip?: string;
}) {
  const autoId = useId();
  const [customSelect, setCustomSelect] = useState(false);
  const errorId = invalid ? `${autoId}-error` : undefined;
  const options = field.options ?? [];
  const choices = value && !options.includes(value) ? [value, ...options] : options;
  const allowCustom = field.key === "finish";
  const required = Boolean(field.required && !disabled);
  const control = {
    id: autoId,
    "data-field": trackField ? field.key : undefined,
    disabled,
    required,
    "aria-invalid": invalid || undefined,
    "aria-describedby": errorId,
  };

  if (field.type === "checkbox") {
    return (
      <div className="grid gap-1.5" data-focus-anchor="">
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input
            {...control}
            type="checkbox"
            className="pvrd-check"
            checked={value === "yes"}
            onChange={(event) => onChange(event.target.checked ? "yes" : "")}
          />
          <span>
            {field.label}
            {field.required ? <RequiredMark /> : null}
          </span>
        </label>
        {invalid && message ? <p id={errorId} role="alert" className="text-sm text-destructive">{message}</p> : null}
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-1.5" data-focus-anchor="">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={autoId}>
          {field.label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        {tooltip ? <FieldTip text={tooltip} /> : null}
      </div>
      {field.type === "textarea" ? (
        <Textarea {...control} value={value} onChange={(event) => onChange(event.target.value)} />
      ) : field.type === "select" ? (
        allowCustom && customSelect ? (
          <div className="flex gap-2">
            <Input
              {...control}
              value={value}
              placeholder={`Enter ${field.label.toLowerCase()}`}
              onChange={(event) => onChange(event.target.value)}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => setCustomSelect(false)}>
              List
            </Button>
          </div>
        ) : (
          <select
            {...control}
            value={value}
            onChange={(event) => {
              if (allowCustom && event.target.value === "__custom__") {
                setCustomSelect(true);
                return;
              }
              onChange(event.target.value);
            }}
            className="pvrd-select h-9 px-3"
          >
            <option value="">Select {field.label.toLowerCase()}</option>
            {choices.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
            {allowCustom ? <option value="__custom__">+ Custom finish…</option> : null}
          </select>
        )
      ) : field.type === "number" ? (
        <NumberInput {...control} min={0} step="any" value={value} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <Input {...control} value={value} onChange={(event) => onChange(event.target.value)} />
      )}
      {invalid && message ? <p id={errorId} role="alert" className="text-sm text-destructive">{message}</p> : null}
    </div>
  );
}

type StagedVariantFile = {
  key: string;
  file: File;
  url: string;
};

function VariantImageField({
  index,
  field,
  images,
  newPrimary,
  onSetPrimary,
  onMoveImage,
  onRemoveSavedImage,
  onStagedChange,
  onToggleNewPrimary,
}: {
  index: number;
  field: CategoryField;
  images: { id: string; url: string; isPrimary: boolean }[];
  newPrimary: boolean;
  onSetPrimary: (imageId: string) => void;
  onMoveImage: (imgIndex: number, direction: -1 | 1) => void;
  onRemoveSavedImage: (imageId: string) => void;
  onStagedChange: (count: number) => void;
  onToggleNewPrimary: (checked: boolean) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const stagedRef = useRef<StagedVariantFile[]>([]);
  const [staged, setStaged] = useState<StagedVariantFile[]>([]);
  const [over, setOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    stagedRef.current = staged;
  }, [staged]);

  useEffect(() => {
    return () => {
      for (const item of stagedRef.current) URL.revokeObjectURL(item.url);
    };
  }, []);

  function syncInput(nextStaged: StagedVariantFile[]) {
    if (inputRef.current) {
      const transfer = new DataTransfer();
      for (const item of nextStaged) transfer.items.add(item.file);
      inputRef.current.files = transfer.files;
    }
    setStaged(nextStaged);
    onStagedChange(nextStaged.length);
  }

  function addFiles(list: FileList | File[]) {
    const incoming = [...list];
    let firstError: string | null = null;
    const accepted: StagedVariantFile[] = [];

    for (const file of incoming) {
      const message = validateImageFile(file);
      if (message) {
        firstError ??= message;
        continue;
      }
      accepted.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        url: URL.createObjectURL(file),
      });
    }

    setLocalError(firstError);
    if (accepted.length === 0) return;
    syncInput([...staged, ...accepted]);
  }

  function removeStaged(key: string) {
    const target = staged.find((item) => item.key === key);
    if (target) URL.revokeObjectURL(target.url);
    setLocalError(null);
    syncInput(staged.filter((item) => item.key !== key));
  }

  return (
    <div className="grid gap-3 rounded-lg border border-border/70 bg-background/90 p-3 sm:col-span-2" data-focus-anchor="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>
          {field.label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <span className="text-[11px] text-muted-foreground">
          Separate gallery for this variant — falls back to main product photos only if empty
        </span>
      </div>

      {images.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-primary">
            Saved variant photos ({images.length})
          </p>
          <div className="flex flex-wrap gap-3">
            {images.map((image, imgIndex) => (
              <div key={image.id} className="w-28 space-y-1.5 rounded-lg border border-border bg-background p-2">
                <img src={image.url} alt="" className="h-20 w-full rounded-md border border-border object-cover" />
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="radio"
                    name={`variantPrimary_${index}`}
                    checked={image.isPrimary}
                    onChange={() => onSetPrimary(image.id)}
                    className="pvrd-radio"
                  />
                  Primary
                </label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Move variant photo ${imgIndex + 1} up`}
                    disabled={imgIndex === 0}
                    onClick={() => onMoveImage(imgIndex, -1)}
                  >
                    Up
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Move variant photo ${imgIndex + 1} down`}
                    disabled={imgIndex === images.length - 1}
                    onClick={() => onMoveImage(imgIndex, 1)}
                  >
                    Down
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Remove variant photo ${imgIndex + 1}`}
                    onClick={() => onRemoveSavedImage(image.id)}
                  >
                    ×
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div
        className={`relative rounded-xl border border-dashed p-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 ${
          localError
            ? "border-destructive bg-destructive/5"
            : over
              ? "border-primary bg-primary/5"
              : "border-border bg-background"
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          const dropped = [...event.dataTransfer.files].filter((item) => item.type.startsWith("image/"));
          if (dropped.length > 0) addFiles(dropped);
        }}
      >
        <input
          ref={inputRef}
          id={id}
          name={`variantImage_${index}`}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          required={field.required && images.length === 0 && staged.length === 0}
          aria-describedby={localError ? `${id}-hint ${id}-error` : `${id}-hint`}
          aria-invalid={localError ? true : undefined}
          className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium md:h-9 md:text-sm"
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])].filter((item) => item.size > 0);
            event.target.value = "";
            if (picked.length > 0) addFiles(picked);
          }}
        />
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
          Select one or more photos, or drop multiple images here (JPG, PNG, or WEBP, up to 5 MB each).
        </p>
        {localError ? (
          <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">
            {localError}
          </p>
        ) : null}
      </div>

      {staged.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-primary">
            Photos queued to upload ({staged.length})
          </p>
          <div className="flex flex-wrap gap-3">
            {staged.map((item) => (
              <div key={item.key} className="w-28 space-y-1.5 rounded-lg border border-primary/30 bg-background p-2">
                <img src={item.url} alt="" className="h-20 w-full rounded-md border border-border object-cover" />
                <p className="truncate text-[11px] text-muted-foreground" title={item.file.name}>
                  {item.file.name}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => removeStaged(item.key)}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
          {images.length > 0 ? (
            <CheckField checked={newPrimary} onChange={(event) => onToggleNewPrimary(event.target.checked)}>
              Use the first new upload as primary for this variant
            </CheckField>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function focusFirst(root: ParentNode | null) {
  root?.querySelector<HTMLElement>('input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)')?.focus();
}

function cssEscape(value: string) {
  return CSS.escape(value);
}

function blankVariant(fields: CategoryField[], parentValue: (key: string) => string): FormVariant {
  const values: Record<string, string> = {};
  for (const field of fields) {
    if (field.type === "image") continue;
    values[field.key] = parentValue(field.key);
  }
  // Start pre-populated and immediately editable; admin can opt into "Keep synced" per field.
  return {
    clientKey: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    values,
    copy: {},
    edited: {},
    images: [],
  };
}

function uniqueVariantFieldKey(label: string, existing: Set<string>) {
  const base =
    label
      .trim()
      .replace(/[^a-zA-Z0-9]+(.)/g, (_, char: string) => char.toUpperCase())
      .replace(/^[A-Z]/, (char) => char.toLowerCase())
      .replace(/[^a-zA-Z0-9]/g, "") || "variantField";
  let key = base;
  let suffix = 2;
  while (existing.has(key)) key = `${base}${suffix++}`;
  return key;
}
