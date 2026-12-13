export function cataloguePdfHref(categoryId: string, generatedAt: Date | string | null, view = false) {
  const version = generatedAt ? new Date(generatedAt).getTime() : 0;
  const params = new URLSearchParams();
  if (view) params.set("view", "1");
  params.set("v", String(Number.isFinite(version) ? version : 0));
  return `/api/catalogues/${categoryId}/download?${params.toString()}`;
}

export function cataloguePdfAbsolute(
  origin: string,
  categoryId: string,
  generatedAt: Date | string | null,
  view = false,
) {
  return `${origin}${cataloguePdfHref(categoryId, generatedAt, view)}`;
}
