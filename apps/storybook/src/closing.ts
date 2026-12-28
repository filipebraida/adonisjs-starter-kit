/** No layer is animated, as it may be for who asks for less motion: it is gone at once. */
export function withoutAnimations() {
  const style = document.createElement("style");
  style.textContent = "* { animation: none !important; }";
  document.head.append(style);
  return () => style.remove();
}
