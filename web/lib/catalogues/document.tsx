import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate } from "@/lib/format";
import type { CataloguePdfModel, CataloguePdfProduct } from "@/lib/catalogues/content";

const navy = "#001F3D";
const navyMid = "#003C6C";
const lime = "#A3CB46";
const steel = "#54789C";
const mist = "#E8F0F6";
const ink = "#142033";

const styles = StyleSheet.create({
  cover: {
    backgroundColor: navy,
    color: "#ffffff",
    paddingTop: 42,
    paddingHorizontal: 46,
    paddingBottom: 40,
    justifyContent: "space-between",
  },
  kicker: {
    color: lime,
    fontSize: 10,
    letterSpacing: 2.2,
    fontFamily: "Helvetica-Bold",
    marginBottom: 28,
  },
  logo: {
    width: 72,
    height: 72,
    objectFit: "contain",
    marginBottom: 16,
    backgroundColor: "#ffffff",
    borderRadius: 8,
  },
  company: {
    fontFamily: "Helvetica-Bold",
    fontSize: 28,
    color: "#ffffff",
  },
  tagline: {
    marginTop: 6,
    fontSize: 12,
    color: "#d5e4c2",
  },
  catalogueLabel: {
    color: lime,
    fontSize: 12,
    letterSpacing: 1.4,
    fontFamily: "Helvetica-Bold",
    marginBottom: 8,
  },
  category: {
    fontFamily: "Helvetica-Bold",
    fontSize: 34,
    lineHeight: 1.15,
    color: "#ffffff",
  },
  meta: {
    marginTop: 14,
    fontSize: 11,
    color: "#d6e2ee",
  },
  contact: {
    fontSize: 10,
    color: "#d6e2ee",
    marginTop: 3,
  },
  body: {
    paddingTop: 42,
    paddingBottom: 36,
    paddingHorizontal: 24,
    fontFamily: "Helvetica",
    color: ink,
  },
  running: {
    position: "absolute",
    top: 16,
    left: 24,
    right: 24,
    fontSize: 8,
    color: steel,
  },
  footer: {
    position: "absolute",
    bottom: 14,
    left: 24,
    right: 24,
    fontSize: 8,
    color: steel,
  },
  rule: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    backgroundColor: lime,
  },
  columns: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  card: {
    width: "48.5%",
    borderWidth: 1,
    borderColor: "#e4ebf2",
    borderRadius: 6,
    overflow: "hidden",
  },
  cardGap: {
    width: "48.5%",
  },
  photoWrap: {
    position: "relative",
    width: "100%",
  },
  photo: {
    width: "100%",
  },
  placeholder: {
    width: "100%",
    height: 188,
    backgroundColor: mist,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    fontFamily: "Helvetica-Bold",
    fontSize: 28,
    color: navyMid,
  },
  stockBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "#3d4f63",
    color: "#ffffff",
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    letterSpacing: 0.4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  copy: {
    paddingHorizontal: 8,
    paddingTop: 7,
    paddingBottom: 8,
  },
  brand: {
    fontSize: 8,
    color: steel,
    fontFamily: "Helvetica-Bold",
  },
  name: {
    marginTop: 2,
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
    lineHeight: 1.25,
    color: navy,
  },
  facts: {
    flexDirection: "row",
    marginTop: 6,
  },
  fact: {
    width: "50%",
    paddingRight: 6,
  },
  factLabel: {
    fontSize: 6.5,
    color: steel,
    letterSpacing: 0.5,
    fontFamily: "Helvetica-Bold",
  },
  factValue: {
    marginTop: 1,
    fontSize: 8,
    lineHeight: 1.25,
    color: ink,
  },
  feature: {
    marginTop: 2,
    fontSize: 7.5,
    lineHeight: 1.3,
    color: "#334155",
  },
  variantTitle: {
    marginTop: 6,
    fontSize: 6.5,
    letterSpacing: 0.5,
    color: steel,
    fontFamily: "Helvetica-Bold",
  },
  variantRow: {
    marginTop: 2,
    fontSize: 7.5,
    lineHeight: 1.3,
    color: ink,
  },
});

export function CatalogueDocument({ model }: { model: CataloguePdfModel }) {
  const generated = formatDate(model.generatedAt);
  const countLabel = `${model.products.length} ${model.products.length === 1 ? "product" : "products"}`;
  return (
    <Document title={`${model.categoryName} Catalogue`} author={model.companyName}>
      <Page size="A4" style={styles.cover}>
        <View style={styles.rule} />
        <View>
          <Text style={styles.kicker}>CATEGORY PDF</Text>
          {model.logo ? (
            // react-pdf Image is not an HTML image and has no alt prop.
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={model.logo} style={styles.logo} />
          ) : null}
          <Text style={styles.company}>{model.companyName}</Text>
          {model.tagline ? <Text style={styles.tagline}>{model.tagline}</Text> : null}
        </View>
        <View>
          <Text style={styles.catalogueLabel}>CATALOGUE</Text>
          <Text style={styles.category}>{model.categoryName}</Text>
          <Text style={styles.meta}>Generated {generated}</Text>
          <Text style={styles.meta}>{countLabel}</Text>
        </View>
        <View>
          {model.address ? <Text style={styles.contact}>{model.address}</Text> : null}
          {model.phone || model.email ? (
            <Text style={styles.contact}>{[model.phone, model.email].filter(Boolean).join("  ·  ")}</Text>
          ) : null}
          {model.website ? <Text style={styles.contact}>{model.website}</Text> : null}
        </View>
      </Page>
      <Page size="A4" style={styles.body}>
        <View style={styles.rule} fixed />
        <Text style={styles.running} fixed>
          {model.companyName}  ·  {model.categoryName} Catalogue
        </Text>
        <Text
          style={styles.footer}
          fixed
          render={({ pageNumber, totalPages }) => `${generated}  ·  ${pageNumber} / ${totalPages}`}
        />
        {productRows(model.products).map((row, index) => (
          <View key={`row-${index}`} style={styles.columns} wrap={false}>
            <ProductCard product={row[0]} />
            {row[1] ? <ProductCard product={row[1]} /> : <View style={styles.cardGap} />}
          </View>
        ))}
      </Page>
    </Document>
  );
}

function productRows(products: CataloguePdfProduct[]) {
  const rows: CataloguePdfProduct[][] = [];
  for (let index = 0; index < products.length; index += 2) {
    rows.push(products.slice(index, index + 2));
  }
  return rows;
}

function ProductCard({ product }: { product: CataloguePdfProduct }) {
  const initial = (product.name.trim()[0] ?? "P").toUpperCase();
  return (
    <View style={styles.card}>
      <View style={styles.photoWrap}>
        {product.image ? (
          // react-pdf Image is not an HTML image and has no alt prop.
          // eslint-disable-next-line jsx-a11y/alt-text
          <Image src={product.image} style={styles.photo} />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.initial}>{initial}</Text>
          </View>
        )}
        {product.outOfStock ? <Text style={styles.stockBadge}>OUT OF STOCK</Text> : null}
      </View>
      <View style={styles.copy}>
        {product.brand || product.sku ? (
          <Text style={styles.brand}>{[product.brand, product.sku].filter(Boolean).join("  ·  ")}</Text>
        ) : null}
        <Text style={styles.name}>{product.name}</Text>
        <View style={styles.facts}>
          <Fact label="SIZE" value={product.size || "-"} />
          <Fact label="FINISH" value={product.finishes || "-"} />
        </View>
        {product.features.map((feature) => (
          <Text key={feature.label} style={styles.feature}>
            {feature.label}: {feature.value}
          </Text>
        ))}
        {product.variants.length > 0 ? (
          <View>
            <Text style={styles.variantTitle}>VARIANTS</Text>
            {product.variants.map((variant, index) => (
              <Text key={`${variant.name}-${index}`} style={styles.variantRow}>
                {[
                  variant.name,
                  variant.finish,
                  variant.size,
                  variant.sku,
                  ...variant.extras.map((extra) => `${extra.label}: ${extra.value}`),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}
