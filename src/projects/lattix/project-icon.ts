import type { ProjectIcon } from "./model";

const svgNamespace = "http://www.w3.org/2000/svg";
const elements = new Set([
  "svg",
  "g",
  "path",
  "circle",
  "rect",
  "ellipse",
  "line",
  "polyline",
  "polygon",
]);
const attributes = new Set([
  "viewbox",
  "width",
  "height",
  "fill",
  "fill-rule",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "d",
  "transform",
  "opacity",
]);
const number = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const safeColor =
  /^(?:none|currentColor|transparent|black|white|red|blue|green|yellow|orange|purple|gray|grey|#[\da-f]{3,8}|rgba?\([\d.,\s%+-]+\))$/i;
const enumAttributes: Record<string, ReadonlySet<string>> = {
  "fill-rule": new Set(["nonzero", "evenodd"]),
  "stroke-linecap": new Set(["butt", "round", "square"]),
  "stroke-linejoin": new Set(["arcs", "bevel", "miter", "miter-clip", "round"]),
};

function safeAttribute(name: string, value: string): boolean {
  const key = name.toLowerCase();
  if (
    !attributes.has(key) ||
    value.length > 8192 ||
    /url\s*\(|javascript:|data:|https?:|file:/i.test(value)
  )
    return false;
  if (key in enumAttributes)
    return enumAttributes[key].has(value.trim().toLowerCase());
  if (key === "fill" || key === "stroke") return safeColor.test(value.trim());
  if (key === "viewbox") {
    const values = value.trim().split(/[\s,]+/);
    return values.length === 4 && values.every((item) => number.test(item));
  }
  if (key === "d" || key === "points") return /^[a-z\d,.\s+-]+$/i.test(value);
  if (key === "transform")
    return /^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([-+\d.e\s,]+\)\s*)+$/i.test(
      value,
    );
  return number.test(value) || /^\d+(?:\.\d+)?(?:px|%)$/i.test(value);
}

function cleanElement(source: Element): SVGElement | undefined {
  if (source.namespaceURI !== svgNamespace || !elements.has(source.localName))
    return undefined;
  const target = document.createElementNS(svgNamespace, source.localName);
  for (const attribute of Array.from(source.attributes)) {
    if (safeAttribute(attribute.name, attribute.value))
      target.setAttribute(attribute.name, attribute.value);
  }
  for (const child of Array.from(source.children)) {
    const safeChild = cleanElement(child);
    if (safeChild) target.append(safeChild);
  }
  return target;
}

function svgIcon(markup: string): SVGSVGElement | undefined {
  if (markup.length > 8192 || /<!DOCTYPE|<!ENTITY/i.test(markup))
    return undefined;
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  const source = parsed.documentElement;
  if (
    source.localName !== "svg" ||
    source.namespaceURI !== svgNamespace ||
    Array.from(parsed.getElementsByTagName("*")).some(
      (node) => node.localName === "parsererror",
    )
  )
    return undefined;
  const safe = cleanElement(source);
  if (!safe || !safe.childElementCount) return undefined;
  if (!safe.hasAttribute("viewBox")) safe.setAttribute("viewBox", "0 0 24 24");
  safe.setAttribute("focusable", "false");
  safe.classList.add("project-avatar-svg");
  return safe as SVGSVGElement;
}

export function projectIconNode(icon?: ProjectIcon): Node | undefined {
  if (!icon) return undefined;
  if (icon.type === "material") {
    if (!/^[a-z0-9_]{1,80}$/.test(icon.name)) return undefined;
    const symbol = document.createElement("span");
    symbol.className = "lattix-material-icon";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = icon.name;
    return symbol;
  }
  return svgIcon(icon.markup);
}
