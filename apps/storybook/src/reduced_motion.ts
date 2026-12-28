function* mediaRules(rules: CSSRuleList): Generator<CSSMediaRule> {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule) yield rule;
    if ("cssRules" in rule) yield* mediaRules(rule.cssRules as CSSRuleList);
  }
}

/**
 * Applies the page's own rules for a media query a script cannot ask the browser
 * for, such as `(pointer: coarse)`. Its return undoes it.
 */
export function applyMedia(query: string) {
  const changed: [CSSMediaRule, string][] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of mediaRules(sheet.cssRules)) {
      const text = rule.media.mediaText;
      if (!text.includes(query)) continue;
      changed.push([rule, text]);
      rule.media.mediaText = text.replace(query, "(min-width: 0px)");
    }
  }
  return () => {
    for (const [rule, text] of changed) rule.media.mediaText = text;
  };
}

/** As if the person had just asked for less motion. Its return turns it off again. */
export const reduceMotion = () =>
  applyMedia("(prefers-reduced-motion: reduce)");
