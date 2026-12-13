export const salesOrderUnits = ["Pkt", "Pcs", "Dzn", "Bnd", "Set", "C.S."] as const;
export type SalesOrderUnit = (typeof salesOrderUnits)[number];

export type SalesOrderSnapshotLine = {
  productId?: string | null;
  variantId?: string | null;
  image?: string | null;
  isManual: boolean;
  particular: string;
  quantity: string;
  unit: string;
  quotedRate?: string | null;
};
