import { Extension } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    lineHeight: {
      setLineHeight: (lineHeight: string) => ReturnType;
      unsetLineHeight: () => ReturnType;
    };
  }
}

export const LineHeight = Extension.create({
  name: "lineHeight",

  addOptions() {
    return {
      types: ["paragraph", "heading"],
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (element) => element.style.lineHeight || null,
            renderHTML: (attributes) => {
              if (!attributes.lineHeight) {
                return {};
              }
              return {
                style: `line-height: ${attributes.lineHeight}`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setLineHeight:
        (lineHeight: string) =>
        ({ commands }) => {
          const pUpdated = commands.updateAttributes("paragraph", { lineHeight });
          const hUpdated = commands.updateAttributes("heading", { lineHeight });
          return pUpdated || hUpdated;
        },
      unsetLineHeight:
        () =>
        ({ commands }) => {
          const pReset = commands.resetAttributes("paragraph", "lineHeight");
          const hReset = commands.resetAttributes("heading", "lineHeight");
          return pReset || hReset;
        },
    };
  },
});
