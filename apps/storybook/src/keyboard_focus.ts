/** A story shown at the size of a phone, where the shells have their tab bar. */
export const ON_A_PHONE = {
  globals: { viewport: { value: "phone" } },
  parameters: {
    viewport: {
      options: {
        phone: {
          name: "Phone",
          styles: { width: "360px", height: "640px" },
          type: "mobile" as const,
        },
      },
    },
  },
};

/** Presses the browser's own key. Only in the tests: no script on the board can. */
export async function pressKey(key: string) {
  const { userEvent } = await import("vitest/browser");
  await userEvent.keyboard(key);
}

/** How much of the element shows, from 0 to 1, by what is on top at 81 points of it. */
function showing(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const at = Array.from({ length: 9 }, (_, index) => (index + 0.5) / 9);
  const points = at.flatMap((x) =>
    at.map((y) =>
      document.elementFromPoint(left + x * width, top + y * height),
    ),
  );
  return (
    points.filter(
      (hit) => hit && (element.contains(hit) || hit.contains(element)),
    ).length / points.length
  );
}

/**
 * Walks from the top of the page to the end of `tabBar` with Tab, or back with
 * Shift+Tab. `hidden` are the stops of the page nobody sees, which WCAG 2.4.11 forbids;
 * `cut`, the ones seen in part, which it allows.
 */
export async function walk(tabBar: HTMLElement, key = "{Tab}") {
  const stops: string[] = [];
  const hidden: string[] = [];
  const cut: string[] = [];
  const seen = new Set<Element>();
  for (;;) {
    await pressKey(key);
    const stop = document.activeElement;
    if (!stop || stop === document.body || seen.has(stop)) break;
    seen.add(stop);
    if (tabBar.contains(stop)) {
      if (stop === tabBar.lastElementChild && key === "{Tab}") break;
      continue;
    }
    const name = stop.getAttribute("aria-label") ?? stop.textContent.trim();
    stops.push(name);
    const part = showing(stop);
    if (part === 0) hidden.push(name);
    else if (part < 1) cut.push(name);
  }
  return { stops, hidden, cut };
}

/** The element as it is on the screen now, once its colours have settled. */
export async function pictureOf(element: Element) {
  const { page } = await import("vitest/browser");
  await Promise.all(
    element.getAnimations({ subtree: true }).map(({ finished }) => finished),
  );
  const base64 = await page.screenshot({ element, save: false });
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height).data;
}

function luminance(pixels: Uint8ClampedArray, at: number) {
  const [red, green, blue] = [0, 1, 2].map((offset) => {
    const value = pixels[at + offset] / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** How many pixels differ by 3:1 or more, the least WCAG asks of a focus indicator. */
export function strongChange(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
) {
  let count = 0;
  for (let at = 0; at < before.length; at += 4) {
    const one = luminance(before, at);
    const other = luminance(after, at);
    if ((Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05) >= 3)
      count++;
  }
  return count;
}
