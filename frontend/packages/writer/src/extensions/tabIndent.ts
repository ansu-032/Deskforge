import { Extension } from "@tiptap/core";

const INDENT_STEP_PT = 18;

export const TabIndent = Extension.create({
  name: "tabIndent",

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.isActive("table")) {
          return false;
        }
        if (this.editor.isActive("taskItem")) {
          return this.editor.commands.sinkListItem("taskItem");
        }
        if (this.editor.isActive("listItem")) {
          return this.editor.commands.sinkListItem("listItem");
        }
        const activeAttrs = this.editor.isActive("heading")
          ? this.editor.getAttributes("heading")
          : this.editor.getAttributes("paragraph");
        const current = typeof activeAttrs.indentLeft === "number" ? activeAttrs.indentLeft : 0;
        return this.editor.commands.setParagraphIndent({
          indentLeft: Math.min(360, current + INDENT_STEP_PT),
        });
      },

      "Shift-Tab": () => {
        if (this.editor.isActive("table")) {
          return false;
        }
        if (this.editor.isActive("taskItem")) {
          return this.editor.commands.liftListItem("taskItem");
        }
        if (this.editor.isActive("listItem")) {
          return this.editor.commands.liftListItem("listItem");
        }
        const activeAttrs = this.editor.isActive("heading")
          ? this.editor.getAttributes("heading")
          : this.editor.getAttributes("paragraph");
        const current = typeof activeAttrs.indentLeft === "number" ? activeAttrs.indentLeft : 0;
        return this.editor.commands.setParagraphIndent({
          indentLeft: Math.max(0, current - INDENT_STEP_PT),
        });
      },
    };
  },
});
