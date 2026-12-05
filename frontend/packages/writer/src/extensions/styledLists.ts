import BulletList from "@tiptap/extension-bullet-list";
import OrderedList from "@tiptap/extension-ordered-list";

export type BulletStyle = "disc" | "circle" | "square" | "dash";
export type NumberStyle =
  | "decimal"
  | "lower-alpha"
  | "upper-alpha"
  | "lower-roman"
  | "upper-roman";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    styledBulletList: {
      setBulletListStyle: (bulletStyle: BulletStyle) => ReturnType;
    };
    styledOrderedList: {
      setOrderedListStyle: (numberStyle: NumberStyle) => ReturnType;
    };
  }
}

export const StyledBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      bulletStyle: {
        default: "disc",
        parseHTML: (element) => element.getAttribute("data-bullet-style") || "disc",
        renderHTML: (attributes) => ({
          "data-bullet-style": attributes.bulletStyle || "disc",
        }),
      },
    };
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setBulletListStyle:
        (bulletStyle: BulletStyle) =>
        ({ editor, chain }) => {
          if (editor.isActive("bulletList")) {
            return chain().updateAttributes("bulletList", { bulletStyle }).run();
          }
          return chain().toggleBulletList().updateAttributes("bulletList", { bulletStyle }).run();
        },
    };
  },
});

export const StyledOrderedList = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      numberStyle: {
        default: "decimal",
        parseHTML: (element) => element.getAttribute("data-number-style") || "decimal",
        renderHTML: (attributes) => ({
          "data-number-style": attributes.numberStyle || "decimal",
        }),
      },
    };
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setOrderedListStyle:
        (numberStyle: NumberStyle) =>
        ({ editor, chain }) => {
          if (editor.isActive("orderedList")) {
            return chain().updateAttributes("orderedList", { numberStyle }).run();
          }
          return chain().toggleOrderedList().updateAttributes("orderedList", { numberStyle }).run();
        },
    };
  },
});
