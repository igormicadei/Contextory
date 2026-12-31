import type { DependencyGraph } from "../projects/dependency-graph";

/** DOM only: labels and evidence always remain text, including untrusted project names. */
export function renderDependencyGraph(
  container: HTMLElement,
  graph: DependencyGraph,
  focusId: string,
  onOpen: (id: string) => void,
  translate: (s: string) => string = (s) => s,
  onFocus?: (id: string) => void,
) {
  container.replaceChildren();
  const el = (tag: string, text = "") => {
    const e = document.createElement(tag);
    e.textContent = translate(text);
    return e;
  };
  const controls = el("div");
  controls.className = "actions";
  const label = el("label", "Focus project"),
    picker = document.createElement("select");
  picker.setAttribute("aria-label", translate("Focus project"));
  const all = document.createElement("option");
  all.value = "";
  all.textContent = translate("All mapped projects");
  picker.append(all);
  for (const node of graph.nodes) {
    const o = document.createElement("option");
    o.value = node.id;
    o.textContent = node.title;
    picker.append(o);
  }
  picker.value = focusId;
  label.append(picker);
  controls.append(label);
  container.append(controls);
  const body = el("div");
  container.append(body);
  const draw = (id: string) => {
    body.replaceChildren();
    const connected = new Set(id ? [id] : graph.nodes.map((n) => n.id));
    let changed = true;
    while (id && changed) {
      changed = false;
      for (const e of graph.edges)
        if (connected.has(e.consumerId) || connected.has(e.providerId))
          for (const n of [e.consumerId, e.providerId])
            if (!connected.has(n)) {
              connected.add(n);
              changed = true;
            }
    }
    const nodes = graph.nodes.filter((n) => connected.has(n.id)),
      edges = graph.edges.filter(
        (e) => connected.has(e.consumerId) && connected.has(e.providerId),
      );
    const title = (n: string) =>
      graph.nodes.find((p) => p.id === n)?.title ?? n;
    const links = (heading: string, ids: string[]) => {
      body.append(el("h3", heading));
      const list = el("ul");
      for (const n of ids) {
        const li = el("li"),
          b = el("button", title(n));
        b.onclick = () => onOpen(n);
        li.append(b);
        list.append(li);
      }
      if (!ids.length) list.append(el("li", "None observed"));
      body.append(list);
    };
    if (id) {
      links(
        "Uses",
        edges.filter((e) => e.consumerId === id).map((e) => e.providerId),
      );
      links(
        "Used by",
        edges.filter((e) => e.providerId === id).map((e) => e.consumerId),
      );
    }
    body.append(
      el(
        "p",
        "Arrows point from a consumer to the library it uses. Select a node to focus its connections; Open project shows its details.",
      ),
    );
    const ns = "http://www.w3.org/2000/svg",
      svg = document.createElementNS(ns, "svg"),
      width = 900,
      height = Math.max(300, Math.ceil(nodes.length / 3) * 125 + 50);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute(
      "aria-label",
      translate("Mapped project dependency graph"),
    );
    svg.classList.add("dependency-graph");
    const positions = new Map(
      nodes.map((n, i) => [
        n.id,
        { x: 30 + (i % 3) * 300, y: 30 + Math.floor(i / 3) * 125 },
      ]),
    );
    for (const edge of edges) {
      const a = positions.get(edge.consumerId)!,
        b = positions.get(edge.providerId)!;
      const line = document.createElementNS(ns, "path");
      line.setAttribute(
        "d",
        `M ${a.x + 110} ${a.y + 46} Q ${(a.x + b.x) / 2 + 170} ${(a.y + b.y) / 2 + 90} ${b.x + 110} ${b.y}`,
      );
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", "currentColor");
      svg.append(line);
      const arrow = document.createElementNS(ns, "path");
      arrow.setAttribute(
        "d",
        `M ${b.x + 105} ${b.y - 8} L ${b.x + 110} ${b.y} L ${b.x + 115} ${b.y - 8}`,
      );
      arrow.setAttribute("fill", "none");
      arrow.setAttribute("stroke", "currentColor");
      svg.append(arrow);
    }
    for (const node of nodes) {
      const p = positions.get(node.id)!,
        g = document.createElementNS(ns, "g"),
        rect = document.createElementNS(ns, "rect"),
        text = document.createElementNS(ns, "text"),
        tip = document.createElementNS(ns, "title");
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", node.title);
      rect.setAttribute("x", String(p.x));
      rect.setAttribute("y", String(p.y));
      rect.setAttribute("width", "230");
      rect.setAttribute("height", "46");
      rect.setAttribute("rx", "6");
      rect.setAttribute(
        "fill",
        node.id === id
          ? "var(--vscode-button-background, #075db0)"
          : "var(--vscode-editor-background, #222)",
      );
      rect.setAttribute("stroke", "currentColor");
      text.setAttribute("x", String(p.x + 10));
      text.setAttribute("y", String(p.y + 29));
      text.setAttribute("fill", "currentColor");
      text.textContent =
        node.title.length > 25 ? node.title.slice(0, 24) + "…" : node.title;
      tip.textContent = node.title;
      g.append(tip, rect, text);
      const focus = () => {
        picker.value = node.id;
        onFocus?.(node.id);
        draw(node.id);
      };
      g.addEventListener("click", focus);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          focus();
        }
      });
      svg.append(g);
    }
    const scroll = el("div");
    scroll.className = "dependency-graph-scroll";
    scroll.append(svg);
    body.append(scroll);
    if (id) {
      const open = el("button", "Open project");
      open.onclick = () => onOpen(id);
      body.append(open);
    }
    const details = el("details"),
      summary = el("summary", "Relationships and evidence");
    details.append(summary);
    const list = el("ul");
    for (const e of edges) {
      const item = el("li", title(e.consumerId) + " → " + title(e.providerId));
      for (const evidence of e.evidence)
        item.append(
          el(
            "p",
            `${translate(evidence.kind)} · ${evidence.path} · ${evidence.detail}`,
          ),
        );
      list.append(item);
    }
    details.append(list);
    body.append(details);
    const coverage = el(
      "p",
      "Only mapped projects and observed declarations are shown. Recorded operations may be historical; declarations do not prove runtime use. Root npm/Python/Git manifests and explicit local package paths are inspected.",
    );
    coverage.className = "muted";
    body.append(coverage);
    if (graph.gaps.length) {
      const gaps = el("details"),
        summary = el(
          "summary",
          translate("Coverage gaps") + ` (${graph.gaps.length})`,
        );
      gaps.append(summary);
      for (const gap of graph.gaps)
        gaps.append(el("p", title(gap.projectId) + ": " + gap.detail));
      body.append(gaps);
    }
  };
  picker.onchange = () => {
    onFocus?.(picker.value);
    draw(picker.value);
  };
  draw(focusId);
}
