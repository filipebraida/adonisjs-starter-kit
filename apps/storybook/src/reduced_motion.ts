const QUERY = "(prefers-reduced-motion: reduce)";

function* mediaRules(rules: CSSRuleList): Generator<CSSMediaRule> {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule) yield rule;
    if ("cssRules" in rule) yield* mediaRules(rule.cssRules as CSSRuleList);
  }
}

/**
 * Applies the page's own rules for `prefers-reduced-motion: reduce`, which a
 * script cannot ask the browser for: each one answers as if the person had just
 * turned the setting on. Its return turns it off again.
 */
export function reduceMotion() {
  const changed: [CSSMediaRule, string][] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of mediaRules(sheet.cssRules)) {
      const text = rule.media.mediaText;
      if (!text.includes(QUERY)) continue;
      changed.push([rule, text]);
      rule.media.mediaText = text.replace(QUERY, "(min-width: 0px)");
    }
  }
  return () => {
    for (const [rule, text] of changed) rule.media.mediaText = text;
  };
}
