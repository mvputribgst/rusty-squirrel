/**
 * Emits a self-contained browser JS snippet from a single-source closure factory
 * (`createInstagramStoryHighlightEngine` / `createCarouselAndReviewEngine`),
 * destructuring only the requested bindings so extension content/hook scripts
 * execute the exact same implementation as TypeScript & unit tests with zero drift.
 */
export interface SharedEngineBinding {
  exportName: string;
  localName?: string;
}

export function emitSharedEngineBindings(
  constName: string,
  factory: () => unknown,
  bindings: ReadonlyArray<string | SharedEngineBinding>
): string {
  const destructureList = bindings
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      return entry.localName && entry.localName !== entry.exportName
        ? `${entry.exportName}: ${entry.localName}`
        : entry.exportName;
    })
    .join(', ');

  return [
    `const ${constName} = (${factory.toString()})();`,
    `const { ${destructureList} } = ${constName};`,
  ].join('\n  ');
}
