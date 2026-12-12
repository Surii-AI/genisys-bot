import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import { BrandName, Trademarked } from "@/components/edition/brand-name";

/**
 * OpenBot's brand marks carry the trademark sign the way open.bot sets it: a small superscript the
 * screen reader skips, so the name is read once and plainly. Any other name stays as it is.
 */

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(cleanup);
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function drawLink(name: string) {
  return render(
    <a href="/">
      <BrandName>{name}</BrandName>
    </a>,
  );
}

test.each(["FIN Bot", "FIN Bot for Business"])(
  "%s is drawn with a superscript trademark sign that is not read aloud",
  (name) => {
    const view = drawLink(name);
    const link = view.getByRole("link", { name });
    expect(link.textContent).toBe(`${name}™`);
    const sign = link.querySelector("sup");
    expect(sign?.textContent).toBe("™");
    expect(sign?.getAttribute("aria-hidden")).toBe("true");
  },
);

test.each(["Acme Assistant", "FIN Bot is ready", "Bots"])(
  "%s is drawn as it is, with no trademark sign",
  (name) => {
    const view = drawLink(name);
    const link = view.getByRole("link", { name });
    expect(link.textContent).toBe(name);
    expect(link.querySelector("sup")).toBeNull();
  },
);

/*
 * Where OpenBot is marked in running words (OpenBot Cloud's sign-in screen and the OpenBot for
 * Business dialog), the sign follows each OpenBot, in prose as in names, and is never read aloud.
 */
test.each([
  ["FIN Bot for Business", "FIN Bot™ for Business"],
  ["Self-hosted FIN Bot", "Self-hosted FIN Bot™"],
  ["Go to your company's FIN Bot", "Go to your company's FIN Bot™"],
  [
    "That's FIN Bot Cloud. Sign in above.",
    "That's FIN Bot™ Cloud. Sign in above.",
  ],
  ["FIN Bot and FIN Bot Desktop", "FIN Bot™ and FIN Bot™ Desktop"],
])("%s is drawn as %s, read as it is written", (words, drawn) => {
  const view = render(
    <a href="/">
      <Trademarked>{words}</Trademarked>
    </a>,
  );
  const link = view.getByRole("link", { name: words });
  expect(link.textContent).toBe(drawn);
  for (const sign of link.querySelectorAll("sup"))
    expect(sign.getAttribute("aria-hidden")).toBe("true");
});

test("words without FIN Bot are drawn as they are", () => {
  const view = render(
    <a href="/">
      <Trademarked>Book a demo</Trademarked>
    </a>,
  );
  const link = view.getByRole("link", { name: "Book a demo" });
  expect(link.innerHTML).toBe("Book a demo");
});
