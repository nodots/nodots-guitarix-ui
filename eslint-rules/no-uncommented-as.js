/**
 * Every `x as T` cast needs a comment on the same line or the line above saying why.
 * `as const` is a literal-narrowing annotation, not a cast, and is allowed.
 */
export default {
  meta: {
    type: "problem",
    docs: { description: "require a comment explaining each `as` type assertion" },
    messages: {
      uncommented: "Explain this `as {{type}}` cast in a comment on the same line or the line above.",
    },
    schema: [],
  },
  create(context) {
    const source = context.sourceCode;
    return {
      TSAsExpression(node) {
        const annotation = node.typeAnnotation;
        if (
          annotation.type === "TSTypeReference" &&
          annotation.typeName.type === "Identifier" &&
          annotation.typeName.name === "const"
        ) {
          return;
        }
        const line = node.loc.start.line;
        const endLine = node.loc.end.line;
        const commented = source
          .getAllComments()
          .some((c) => c.loc.end.line === line - 1 || (c.loc.start.line >= line && c.loc.start.line <= endLine));
        if (!commented) {
          context.report({ node, messageId: "uncommented", data: { type: source.getText(annotation) } });
        }
      },
    };
  },
};
