import { defineHastPlugin, type HastNode, type MdxJsxFlowElementHast, type MdxJsxTextElementHast } from "satteri";
import type { ElementContent } from "hast";

const idOf = (node: MdxJsxFlowElementHast | MdxJsxTextElementHast) =>
  String(node.attributes.find((attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "id")?.value);

const text = (value: string): ElementContent => ({ type: "text", value });

/**
 * Numbers a list of references and turns citations into links to them.
 * A reference takes its number from its position in the list. A citation
 * can name several references, separated by spaces. A citation never breaks
 * across lines. It also stays on the same line as the word before it. An
 * unknown or duplicate id stops the build.
 *
 * Example:
 * DECT NR+ is part of IMT-2020 <Ref id="etsi-2021b itu-r-2022" />.
 *
 * <ol>
 * <Reference id="etsi-2021b">ETSI (2021b) …</Reference>
 * <Reference id="itu-r-2022">ITU-R (2022) …</Reference>
 * </ol>
 */
export const hastReferences = () => {
  const numbers = new Map<string, number>();

  return defineHastPlugin({
    name: "hast-references",
    before(root) {
      const collect = (node: HastNode) => {
        if (node.type === "mdxJsxFlowElement" && node.name === "Reference") {
          const id = idOf(node);
          if (numbers.has(id)) throw new Error(`Duplicate reference "${id}"`);
          numbers.set(id, numbers.size + 1);
        }
        if ("children" in node) node.children.forEach(collect);
      };
      collect(root);
    },
    mdxJsxFlowElement: {
      filter: ["Reference"],
      visit(node, context) {
        context.replaceNode(node, {
          type: "element",
          tagName: "li",
          properties: { id: `ref-${idOf(node)}` },
          children: node.children,
        });
      },
    },
    mdxJsxTextElement: {
      filter: ["Ref"],
      visit(node, context) {
        const ids = idOf(node).split(/\s+/);
        const unknown = ids.find((id) => !numbers.has(id));
        if (unknown) throw new Error(`Unknown reference "${unknown}"`);

        const links = ids
          .sort((a, b) => numbers.get(a)! - numbers.get(b)!)
          .flatMap((id, i): ElementContent[] => [
            text(i ? ", " : " ["),
            {
              type: "element",
              tagName: "a",
              properties: { href: `#ref-${id}` },
              children: [text(String(numbers.get(id)))],
            },
          ]);

        const previous = context.parent(node)?.children[context.indexOf(node)! - 1];
        if (previous?.type === "text") context.replaceNode(previous, text(previous.value.trimEnd()));

        context.replaceNode(node, {
          type: "element",
          tagName: "span",
          properties: { className: ["whitespace-nowrap"] },
          children: [...links, text("]")],
        });
      },
    },
  });
};
