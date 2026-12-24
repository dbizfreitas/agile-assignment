const PRODUCT = "Sprint Board";

/** Título de aba: "Compromisso · Sprint Board". */
export function pageTitle(name?: string): string {
  return name ? `${name} · ${PRODUCT}` : PRODUCT;
}

/** Metadados de uma rota: título da aba e prévia de link, sem imagem. */
export function pageMeta({
  name,
  description,
  noindex,
}: {
  name?: string;
  description?: string;
  noindex?: boolean;
}) {
  const title = pageTitle(name);
  return [
    { title },
    ...(description ? [{ name: "description", content: description }] : []),
    { property: "og:title", content: title },
    ...(description ? [{ property: "og:description", content: description }] : []),
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    ...(noindex ? [{ name: "robots", content: "noindex" }] : []),
  ];
}
