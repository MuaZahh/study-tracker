function slug(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function padVariant(value) {
  return String(value).padStart(2, "0");
}

export function buildCreativeId({
  angleId,
  hookIndex,
  personaIndex,
  templateIndex,
  date,
  variantIndex,
}) {
  const compactDate = String(date).replace(/-/g, "");
  return [
    "recall",
    slug(angleId),
    `h${padVariant(hookIndex)}`,
    `p${padVariant(personaIndex)}`,
    `t${padVariant(templateIndex)}`,
    compactDate,
    `v${padVariant(variantIndex)}`,
  ].join("_");
}
