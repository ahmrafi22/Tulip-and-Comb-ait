import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import pg from "pg";

let db: pg.Client;
const problems: string[] = [];

test.beforeAll(async () => {
  db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
});
test.afterAll(() => db.end());
test.beforeEach(async ({ page }) => {
  await db.query("delete from sessions");
  problems.length = 0;
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && problems.push(m.text()));
});
test.afterEach(() => expect(problems).toEqual([]));

const row = (page: Page, token: string) => page.locator(`li[data-token="${token}"]`);
const tokens = (page: Page) => page.locator("li[data-token]").evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.token));
const status = async (token: string) =>
  (await db.query("select status, chair, out_of_turn_reason as reason from customers where token = $1", [token])).rows[0];
const addForm = (page: Page) => page.locator("form:visible").filter({ hasText: "Add to Queue" });
const finishFirst = (page: Page) => page.getByRole("button", { name: "Finish W-03 · Nabila S." }).click();
const menu = async (page: Page, name: string, item: string) => {
  const more = page.getByRole("button", { name: `More for ${name}` });
  await more.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300); // an open menu closes when the page scrolls, so let the scroll end
  await more.click();
  await page.getByRole("button", { name: item, exact: true }).click();
};
async function dragTo(page: Page, from: Locator, to: () => Locator) {
  await from.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500); // let rows finish moving
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + 60, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 80, a.y + a.height / 2 - 10, { steps: 4 });
  await page.waitForTimeout(250);
  const b = (await to().boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.waitForTimeout(150);
}

test("home opens the staff page with the sample queue", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/staff$/);
  expect(await tokens(page)).toEqual(["A-01", "A-02", "W-04", "A-03", "W-05", "W-06"]);
  await expect(page.getByRole("button", { name: "Finish W-03 first" })).toBeDisabled();
});

test("finish, then call the next person", async ({ page }) => {
  await page.goto("/staff");
  await finishFirst(page);
  await page.getByRole("button", { name: "Call A-01 · Karim H." }).click();
  await expect(page.getByRole("button", { name: "Finish A-01 · Karim H." })).toBeVisible();
  await expect(row(page, "A-01")).toHaveCount(0);
  expect(await status("A-01")).toMatchObject({ status: "serving", chair: 1, reason: null });
});

test("pressing Call twice quickly calls one person", async ({ page }) => {
  await page.goto("/staff");
  await finishFirst(page);
  await page.getByRole("button", { name: "Call A-01 · Karim H." }).dblclick();
  await expect(page.getByRole("button", { name: "Finish A-01 · Karim H." })).toBeVisible();
  expect((await db.query("select 1 from customers where status = 'serving'")).rowCount).toBe(1);
});

test("two staff call together: the second is told the queue changed", async ({ page, browser }) => {
  await page.goto("/staff");
  await finishFirst(page);
  const other = await browser.newPage();
  await other.goto("/staff");
  const call = (p: Page) => p.getByRole("button", { name: "Call A-01 · Karim H." });
  await other.route("**/api/staff", (r) => r.abort()); // keep it out of date
  await expect(call(other)).toBeVisible();
  await call(page).click();
  await call(other).click();
  await expect(page.getByText("A-01 called")).toBeVisible();
  await expect(other.getByText("The queue changed. Check who is next.")).toBeVisible();
  expect((await db.query("select 1 from customers where status = 'serving'")).rowCount).toBe(1);
  await other.close();
});

test("add a walk-in, with a clear message when the name is missing", async ({ page }) => {
  await page.goto("/staff");
  await addForm(page).getByRole("button", { name: "Add to Queue" }).click();
  await expect(page.getByText("Enter the customer's name.")).toBeVisible();
  await expect(addForm(page).getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Rumi P.");
  await page.keyboard.press("Enter");
  await expect(row(page, "W-07")).toContainText("Rumi P.");
});

test("time slider: drag, tap, buttons and keys, then add the appointment", async ({ page }) => {
  // The slider counts from the last 5-minute mark, so do not start just before a new one.
  test.setTimeout(45_000);
  const left = 300_000 - (Date.now() % 300_000);
  if (left < 15_000) await page.waitForTimeout(left + 500);
  await page.goto("/staff");
  await addForm(page).getByText("Appointment", { exact: true }).click();
  const slider = page.getByRole("slider", { name: "Appointment time" });
  const value = async () => Number(await slider.getAttribute("aria-valuenow"));
  await expect.poll(value).toBe(30);
  await page.getByRole("button", { name: "5 minutes later" }).click();
  await expect.poll(value).toBe(35);
  await page.getByRole("button", { name: "5 minutes earlier" }).click();
  await slider.focus();
  await page.keyboard.press("PageUp");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(value).toBe(55);
  await page.keyboard.press("Home");
  await expect.poll(value).toBe(0);
  await page.waitForTimeout(600);

  const box = (await slider.boundingBox())!;
  const mid = { x: box.x + box.width / 2, y: box.y + 20 };
  await page.mouse.click(mid.x + 72, mid.y);
  await expect.poll(value).toBe(30);
  await page.waitForTimeout(600);
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x - 144, mid.y, { steps: 12 });
  await page.waitForTimeout(150); // no flick
  await page.mouse.up();
  await expect.poll(value).toBe(90);
  // Dragging past the start springs back to it.
  await page.waitForTimeout(600);
  await page.mouse.move(mid.x - 100, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x + 160, mid.y, { steps: 5 });
  await page.waitForTimeout(150);
  await page.mouse.move(mid.x + 165, mid.y);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect.poll(value).toBe(0);

  await page.keyboard.press("Tab");
  await slider.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("PageUp");
  const shown = (await slider.getAttribute("aria-valuetext"))!.split(",")[0];
  await addForm(page).getByLabel("Name").fill("Asha B.");
  await addForm(page).getByRole("button", { name: "Add to Queue" }).click();
  await expect(row(page, "A-04")).toContainText(shown);
});

test("mark arrived, change time and no-show", async ({ page }) => {
  await page.goto("/staff");
  await page.getByRole("button", { name: "Mark A-03 · Sadia R. as arrived" }).click();
  await expect(row(page, "A-03")).toContainText("Here");

  await menu(page, "A-03 · Sadia R.", "Change Time");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("slider").focus();
  await page.keyboard.press("End");
  await dialog.getByRole("button", { name: "Save Time" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await tokens(page)).at(-1)).toBe("A-03");

  await menu(page, "W-05 · Mitu R.", "Mark No-show");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(row(page, "W-05")).toBeVisible();
  await menu(page, "W-05 · Mitu R.", "Mark No-show");
  await page.getByRole("alertdialog").getByRole("button", { name: "Mark No-show" }).click();
  await expect(row(page, "W-05")).toHaveCount(0);
  expect((await status("W-05")).status).toBe("no_show");
});

test("settings update every wait", async ({ page }) => {
  await page.goto("/staff");
  const before = await row(page, "W-06").innerText();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Increase People serving" }).click();
  await page.getByRole("slider", { name: "Minutes per customer" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Save Settings" }).click();
  await expect(page.getByText("Chair 2 is free")).toBeVisible();
  expect(await row(page, "W-06").innerText()).not.toBe(before);
  const { rows } = await db.query("select staff_count, minutes_per_customer from sessions");
  expect(rows[0]).toEqual({ staff_count: 2, minutes_per_customer: 20 });
});

test("drag the next person to a chair to call them", async ({ page }) => {
  await page.goto("/staff");
  await finishFirst(page);
  const chair = page.locator("li", { hasText: "Chair 1 is free" });
  await expect(chair).toBeVisible();
  await dragTo(page, row(page, "A-01"), () => chair);
  await expect(chair).toContainText("Drop to call A-01");
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Finish A-01 · Karim H." })).toBeVisible();
});

test("drag someone else to a chair: a reason is needed and saved", async ({ page }) => {
  await page.goto("/staff");
  await finishFirst(page);
  const chair = page.locator("li", { hasText: "Chair 1 is free" });
  await dragTo(page, row(page, "W-05"), () => chair);
  await page.mouse.up();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Call W-05" }).click();
  await expect(dialog.getByText("Choose a reason.")).toBeVisible();
  await dialog.getByText("Quick job").click();
  await dialog.getByRole("button", { name: "Call W-05" }).click();
  await expect(page.getByText("Out of turn: Quick job")).toBeVisible();
  expect(await status("W-05")).toMatchObject({ status: "serving", reason: "Quick job" });
});

test("drag to Arrived and to No-show; a busy chair and an empty drop do nothing", async ({ page }) => {
  await page.goto("/staff");
  await dragTo(page, row(page, "A-01"), () => page.locator("li", { hasText: "Chair 1" }).first());
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await status("A-01")).status).toBe("waiting");

  await dragTo(page, row(page, "A-03"), () => page.locator('[data-drop="dock-arrived"]'));
  await page.mouse.up();
  await expect(row(page, "A-03")).toContainText("Here");

  await dragTo(page, row(page, "W-06"), () => page.locator('[data-drop="dock-no-show"]'));
  await page.mouse.up();
  await page.getByRole("alertdialog").getByRole("button", { name: "Mark No-show" }).click();
  await expect(row(page, "W-06")).toHaveCount(0);
});

test("a person who is not here cannot be dropped on a chair", async ({ page }) => {
  await page.goto("/staff");
  await finishFirst(page);
  const chair = page.locator("li", { hasText: "Chair 1 is free" });
  await dragTo(page, row(page, "A-03"), () => chair);
  await expect(chair).toContainText("Mark Arrived first");
  await page.mouse.up();
  expect((await status("A-03")).status).toBe("booked");
});

test("touch: hold to lift and drop on the dock, swipe still scrolls", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/staff");
  await finishFirst(page);
  await expect(page.getByRole("button", { name: "Call A-01 · Karim H." })).toBeVisible();
  const cdp = await context.newCDPSession(page);
  const touch = (type: string, x?: number, y?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: x === undefined ? [] : [{ x, y: y! }] });

  await row(page, "A-01").scrollIntoViewIfNeeded();
  let box = (await row(page, "A-01").boundingBox())!;
  const top = await page.evaluate(() => scrollY);
  await touch("touchStart", 120, box.y + 20);
  for (let i = 1; i <= 8; i++) await touch("touchMove", 120, box.y + 20 - i * 20);
  await touch("touchEnd");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top);
  await page.waitForTimeout(500);

  await row(page, "A-01").evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(200);
  box = (await row(page, "A-01").boundingBox())!;
  await touch("touchStart", 120, box.y + 20);
  await page.waitForTimeout(350);
  await touch("touchMove", 125, box.y + 25);
  const dock = page.locator('[data-drop="dock-chair-1"]');
  await expect(dock).toBeVisible();
  await page.waitForTimeout(250);
  const target = (await dock.boundingBox())!;
  for (let i = 1; i <= 8; i++) {
    await touch("touchMove", 125 + ((target.x + target.width / 2 - 125) * i) / 8, box.y + 25 + ((target.y + 30 - box.y - 25) * i) / 8);
  }
  await page.waitForTimeout(150);
  await touch("touchEnd");
  await expect(page.getByRole("button", { name: "Finish A-01 · Karim H." })).toBeVisible();
  await context.close();
});

test("public page: same order, no names, and pinning lives in the link", async ({ page, request }) => {
  await page.goto("/staff");
  const order = await tokens(page);
  const raw = await (await request.get("/api/public")).text();
  expect(raw).not.toMatch(/Karim|Nabila|name|"id"/);
  await page.goto("/queue");
  expect(await page.content()).not.toMatch(/Karim|Nabila/);
  expect(await page.locator("ol [data-row] > span:first-child").allInnerTexts()).toEqual(order);
  await page.getByRole("button", { name: /W-04/ }).click();
  await expect(page).toHaveURL(/token=W-04/);
  await page.reload();
  const place = page.getByRole("region", { name: "Your place" });
  await expect(place).toContainText("2 people ahead of you.");
  await page.goto("/queue?token=W-03");
  await expect(place).toContainText("It's your turn");
  await page.goto("/queue?token=W-99");
  await expect(place).toContainText("Not in the queue");
});

const SCREENS = [["small phone", 320, 568], ["phone in Safari", 390, 664], ["phone", 390, 844], ["phone sideways", 844, 390], ["tablet", 820, 1180], ["laptop", 1280, 720], ["wide laptop", 1536, 730], ["tv", 1920, 1080], ["upright tv", 1080, 1920]] as const;
const CROWDS = [["quiet", 0, 0], ["normal", 1, 6], ["packed", 6, 60]] as const;

for (const [crowd, chairs, waiting] of CROWDS) test(`public page: everything fits one screen, ${crowd}`, async ({ page }) => {
  test.setTimeout(60_000);
  await page.route("**/api/public", async (route) => {
    const view = await (await route.fetch()).json();
    view.chairs = Math.max(1, chairs);
    view.serving = Array.from({ length: chairs }, (_, i) => ({ token: `A-${20 + i}`, chair: i + 1, calledAt: view.now - 3_700_000 }));
    view.queue = Array.from({ length: waiting }, (_, i) => ({ ...view.queue[0], token: `W-${30 + i}`, position: i + 1, type: "appointment", here: i % 2 === 0, wait: { low: i * 5, high: i * 5 + 10 } }));
    await route.fulfill({ json: view });
  });
  const check = () => page.evaluate(() => {
    const root = document.documentElement;
    const problems: string[] = [];
    if (root.scrollHeight > innerHeight) problems.push(`scrolls down ${root.scrollHeight - innerHeight}`);
    if (root.scrollWidth > innerWidth) problems.push(`scrolls sideways ${root.scrollWidth - innerWidth}`);
    // Every line of text must be inside its card.
    const walk = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const parent = walk.currentNode.parentElement!;
      if (parent.closest(".sr-only, [data-marquee]") || !walk.currentNode.textContent!.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const t = range.getBoundingClientRect();
      const card = (parent.closest("section") ?? document.querySelector("main")!).getBoundingClientRect();
      if (t.width && (t.top < card.top - 1 || t.bottom > card.bottom + 1 || t.left < card.left - 1 || t.right > card.right + 1)) problems.push(`"${walk.currentNode.textContent}" leaves its card`);
    }
    const rows = [...document.querySelectorAll("ol li")].map((e) => e.getBoundingClientRect());
    rows.forEach((r, i) => { if (i && r.top < rows[i - 1].bottom - 1) problems.push("rows overlap"); });
    return problems;
  });
  for (const link of ["/queue", "/queue?token=W-31"]) {
    await page.goto(link);
    await expect(waiting ? page.locator("ol").getByText("W-30") : page.getByText("No one is waiting.")).toBeVisible({ timeout: 10_000 });
    for (const [screen, width, height] of SCREENS) {
      const name = `${crowd}, ${screen}, ${link}`;
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      // Rows slide into place, so give them a moment before judging.
      await expect.soft.poll(check, { message: name, timeout: 2_000 }).toEqual([]);
      if (crowd === "normal" && height > 600) await expect.soft(page.locator("ol li"), name).toHaveCount(6, { timeout: 1_000 });
      if (crowd === "packed") await expect.soft(page.getByRole("button", { name: "Later in the queue" }), name).toBeVisible({ timeout: 1_000 });
      await page.screenshot({ path: `test-results/shots/fit-${crowd}-${screen}${link.includes("=") ? "-pinned" : ""}.png`.replaceAll(" ", "-") });
    }
  }
});

test("public page: a long queue turns its own pages on a big screen, and by hand on a phone", async ({ browser }) => {
  const context = await browser.newContext();
  const open = async (width: number, height: number) => {
    const page = await context.newPage();
    await page.setViewportSize({ width, height });
    await page.route("**/api/public", async (route) => {
      const view = await (await route.fetch()).json();
      view.queue = Array.from({ length: 20 }, (_, i) => ({ ...view.queue[0], token: `W-${30 + i}`, position: i + 1 }));
      await route.fulfill({ json: view });
    });
    await page.goto("/queue");
    await expect(page.getByText(/^1–\d+ of 20$/)).toBeVisible({ timeout: 10_000 });
    return page;
  };
  const [tv, phone] = await Promise.all([open(1920, 1080), open(390, 844)]);
  await expect(tv.locator("ol").getByText("W-30")).toBeHidden({ timeout: 10_000 });
  await expect(phone.locator("ol").getByText("W-30")).toBeVisible();
  // Every person is on some page, once.
  const seen: string[] = [];
  while (seen.length < 20) {
    seen.push(...(await phone.locator("ol [data-row] > span:first-child").allInnerTexts()));
    await phone.getByRole("button", { name: "Later in the queue" }).click();
    await phone.waitForTimeout(300);
  }
  expect(seen).toEqual(Array.from({ length: 20 }, (_, i) => `W-${30 + i}`));
  await expect(phone.getByText(/^1–\d+ of 20$/)).toBeVisible();
  await context.close();
});

test("public page: the longest wait never runs into other text on a phone", async ({ page }) => {
  await page.route("**/api/public", async (route) => {
    const view = await (await route.fetch()).json();
    for (const row of view.queue) row.wait = { low: 0, high: 5 };
    await route.fulfill({ json: view });
  });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/queue");
    const rows = page.locator("ol button");
    await expect(rows.last()).toContainText("Under 5 min");
    const overlaps = await rows.evaluateAll((all) => all.flatMap((row) => {
      const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      const boxes: { text: string; r: DOMRect }[] = [];
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (node.parentElement!.closest(".sr-only") || !node.textContent!.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        boxes.push({ text: node.textContent!, r: range.getBoundingClientRect() });
      }
      return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) =>
        Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 4,
      ).map((b) => `${a.text} / ${b.text}`));
    }));
    expect(overlaps).toEqual([]);
    await page.screenshot({ path: `test-results/shots/long-wait-${width}.png` });
  }
});

test("moving text: says who is next, loops without a gap, stops when pressed, and is still with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/queue");
  const strip = page.locator("[data-marquee]");
  await expect(strip).toContainText("A-01 is next, please be ready");
  expect((await strip.boundingBox())!.height).toBeLessThanOrEqual(44);
  const track = strip.locator("button > span");
  const left = () => track.evaluate((e) => e.getBoundingClientRect().left);
  const start = await left();
  await page.waitForTimeout(500);
  expect(await left()).toBeLessThan(start - 5);
  // One copy must cover the strip, or the end of the loop would show a gap.
  expect(await track.evaluate((e) => e.firstElementChild!.getBoundingClientRect().width - e.parentElement!.getBoundingClientRect().width)).toBeGreaterThanOrEqual(0);
  // The messages follow each other closely, on a wide screen too.
  const gaps = await track.evaluate((e) => {
    const boxes = [...e.children].flatMap((copy) => [...copy.children]).map((m) => m.getBoundingClientRect());
    return boxes.slice(1).map((b, i) => b.left - boxes[i].right);
  });
  expect(Math.max(...gaps)).toBeLessThan(60);
  await page.getByRole("button", { name: "Stop the moving text" }).click();
  await page.mouse.move(5, 5);
  await expect(page.getByRole("button", { name: "Start the moving text" })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const held = await left();
  await page.waitForTimeout(400);
  expect(await left()).toBe(held);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const outside = await track.locator("span:visible").evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().right > innerWidth).length);
  expect(outside).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
});

test("a change on the staff page reaches the public page", async ({ page, browser }) => {
  const screen = await browser.newPage();
  await screen.goto("/queue");
  await page.goto("/staff");
  await finishFirst(page);
  await page.getByRole("button", { name: "Call A-01 · Karim H." }).click();
  await expect(screen.getByRole("region", { name: "Now serving" })).toContainText("A-01");
  await screen.close();
});

test("a lost connection is shown, and clears when it returns", async ({ page }) => {
  await page.goto("/queue");
  await page.route("**/api/public", (r) => r.abort());
  await expect(page.getByText(/No connection. Last updated/)).toBeVisible();
  await page.unroute("**/api/public");
  await expect(page.getByText(/No connection/)).toHaveCount(0);
});

test("an empty queue says what to do", async ({ page }) => {
  await page.goto("/staff");
  await db.query("update customers set status = 'done'");
  await page.reload();
  await expect(page.getByText("No one is waiting. Add a customer to start.").first()).toBeVisible();
  await page.goto("/queue");
  await expect(page.getByText("No one is waiting.")).toBeVisible();
});

test("keyboard only: finish, call, and use a menu", async ({ page }) => {
  await page.goto("/staff");
  const tabTo = async (target: Locator) => {
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate((e) => e === document.activeElement).catch(() => false)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error("Could not reach it with Tab");
  };
  await tabTo(page.getByRole("button", { name: "Finish W-03 · Nabila S." }));
  await page.keyboard.press("Enter");
  const call = page.getByRole("button", { name: "Call A-01 · Karim H." });
  await expect(call).toBeEnabled();
  await tabTo(call);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Finish A-01 · Karim H." })).toBeVisible();
  await tabTo(page.getByRole("button", { name: "More for W-04 · Tanvir A." }));
  await page.keyboard.press("Enter");
  await tabTo(page.getByRole("button", { name: "Mark No-show", exact: true }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("the server refuses bad requests", async ({ request }) => {
  const post = (url: string, data: unknown) => request.post(url, { data: data as object });
  expect((await request.post("/api/customers", { data: "nope", headers: { "Content-Type": "text/plain" } })).status()).toBe(400);
  expect((await post("/api/customers", { type: "walk_in", name: "" })).status()).toBe(400);
  expect((await post("/api/customers", { type: "appointment", name: "A", scheduledAt: 1e300 })).status()).toBe(400);
  expect((await post("/api/customers", { type: "walk_in", name: "a\u0000b" })).status()).toBeLessThan(500);
  expect((await post("/api/customers/not-a-uuid", { action: "arrived" })).status()).toBe(409);
  expect((await post("/api/customers/x", { action: "drop table" })).status()).toBe(400);
  expect((await post("/api/settings", { staffCount: 99 })).status()).toBe(400);
});

test("every button is fully round", async ({ page }) => {
  await page.goto("/staff");
  const square = () => page.locator("button:visible, a:visible").evaluateAll((all) =>
    all.filter((e) => !e.closest("ol, [role=menu]") || e.matches("[aria-label], [class*=button-press]"))
      .filter((e) => { const b = e.getBoundingClientRect(); return parseFloat(getComputedStyle(e).borderTopLeftRadius) < Math.min(b.width, b.height) / 2 - 1; })
      .map((e) => e.getAttribute("aria-label") ?? e.textContent));
  expect(await square()).toEqual([]);
  await addForm(page).getByText("Appointment", { exact: true }).click();
  expect(await square()).toEqual([]);
  await page.getByRole("button", { name: "Settings" }).click();
  expect(await square()).toEqual([]);
});

test("neighbours never touch: Arrived beside the wait, and unpin beside the text on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("/staff");
  const arrived = page.getByRole("button", { name: "Mark A-03 · Sadia R. as arrived" });
  const wait = (await row(page, "A-03").locator("number-flow-react").last().boundingBox())!;
  expect((await arrived.boundingBox())!.x - (wait.x + wait.width)).toBeGreaterThanOrEqual(8);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/queue?token=A-03");
  const card = page.getByRole("region", { name: "Your place" });
  const token = (await card.getByText("A-03", { exact: true }).boundingBox())!;
  const unpin = (await card.getByRole("button", { name: "Unpin A-03" }).boundingBox())!;
  expect(unpin.x).toBeGreaterThan(200);
  expect(Math.abs(unpin.y + unpin.height / 2 - (token.y + token.height / 2))).toBeLessThan(4);
});

test("with several chairs the Call button stays on the first screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/staff");
  await page.getByRole("button", { name: "Settings" }).click();
  for (let i = 0; i < 2; i++) await page.getByRole("dialog").getByRole("button", { name: /increase/i }).first().click();
  await page.getByRole("button", { name: "Save Settings" }).click();
  const call = page.getByRole("button", { name: "Call A-01 · Karim H." });
  await expect(call).toBeInViewport({ ratio: 1 });
  await call.click();
  await expect(page.getByRole("button", { name: "Finish A-01 · Karim H." })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Call [AW]-\d+ ·/ })).toBeInViewport({ ratio: 1 });
});

test("booking warning: same time, too close, own time, and enough chairs", async ({ page }) => {
  test.setTimeout(45_000);
  const left = 300_000 - (Date.now() % 300_000);
  if (left < 15_000) await page.waitForTimeout(left + 500);
  await page.goto("/staff");
  const form = addForm(page);
  const hint = form.getByRole("status");
  const later = form.getByRole("button", { name: "5 minutes later" });
  await form.getByText("Appointment", { exact: true }).click();
  // Starts at a time with room. A-03 is 15 minutes later, one visit away.
  await expect(hint).toHaveText("Slide to choose. Bars are other bookings.");
  const top = (await form.getByRole("button", { name: "Add to Queue" }).boundingBox())!.y;
  await later.click();
  await expect(hint).toHaveText(/^Overlaps with A-03 at .+ Someone may have to wait\.$/);
  await later.click();
  await later.click();
  await expect(hint).toHaveText("A-03 is also booked at this time. Someone may have to wait.");
  expect((await form.getByRole("button", { name: "Add to Queue" }).boundingBox())!.y).toBeCloseTo(top, 0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // It warns, but does not stop the booking. The next one starts clear of both.
  await form.getByLabel("Name").fill("Rima S.");
  await form.getByRole("button", { name: "Add to Queue" }).click();
  await expect(row(page, "A-04")).toBeVisible();
  await expect(hint).toHaveText("A-03 and A-04 are also booked at this time. Someone may have to wait.");

  // Changing a time never warns about the person's own booking.
  await menu(page, "A-04 · Rima S.", "Change Time");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toHaveText("A-03 is also booked at this time. Someone may have to wait.");
  for (let i = 0; i < 3; i++) await dialog.getByRole("button", { name: "5 minutes later" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Slide to choose. Bars are other bookings.");
  await dialog.getByRole("button", { name: "Save Time" }).click();
  await expect(dialog).toBeHidden();

  // With two chairs, one other booking is fine.
  await db.query("update sessions set staff_count = 2, version = version + 1");
  await expect(hint).toHaveText("A-03 is also booked at this time. There are enough chairs.", { timeout: 10_000 });
});

test("visit length: longer waits behind, the chair, and the warning", async ({ page }) => {
  test.setTimeout(60_000);
  const left = 300_000 - (Date.now() % 300_000);
  if (left < 25_000) await page.waitForTimeout(left + 500);
  await page.goto("/staff");
  const form = addForm(page);
  const length = form.getByRole("slider", { name: "Visit length" });
  await expect(length).toHaveValue("15");
  await expect(form.getByText("Usually 15 min")).toBeVisible();

  // Dragging moves it in steps of 5. The focus ring is only for the keyboard.
  const track = form.locator(".group-has-data-focus-visible\\:ring-2");
  const ring = () => track.evaluate((e) => e.closest(".group")!.querySelector("[data-focus-visible]") !== null);
  const bar = (await track.boundingBox())!;
  await page.mouse.move(bar.x + 30, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2, { steps: 8 });
  await page.mouse.up();
  const dragged = Number(await length.inputValue());
  expect(dragged % 5).toBe(0);
  expect(dragged).toBeGreaterThan(80);
  expect(dragged).toBeLessThan(105);
  expect(await ring()).toBe(false);
  await page.keyboard.press("Home");
  await expect(length).toHaveValue("5");
  expect(await ring()).toBe(true);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(length).toHaveValue("15");

  // An hour-long walk-in. Their own row says so, and the form goes back to usual.
  await length.focus();
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await expect(length).toHaveValue("60");
  const joinNow = form.getByText("Wait if they join now").locator("..");
  await expect(joinNow).toContainText("90–120 min");
  await form.getByLabel("Name").fill("Rima S.");
  await form.getByRole("button", { name: "Add to Queue" }).click();
  await expect(row(page, "W-07")).toContainText("60 min visit");
  await expect(row(page, "W-06")).not.toContainText("min visit");
  await expect(length).toHaveValue("15");
  await expect(joinNow).toContainText("140–195 min"); // 100 minutes, and now 60 more
  const { rows } = await db.query("select token, minutes from customers where token in ('W-06', 'W-07') order by token");
  expect(rows).toEqual([{ token: "W-06", minutes: null }, { token: "W-07", minutes: 60 }]);

  // The person in the chair needs longer, so the next one waits longer.
  await expect(row(page, "A-01")).toContainText("5–15 min");
  await menu(page, "W-03 · Nabila S.", "Change Length");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("slider").focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Save Length" }).click();
  await expect(page.getByText("Planned 45 min")).toBeVisible();
  await expect(row(page, "A-01")).toContainText("35–50 min");

  // A longer booking runs into the next one, and the dialog says so.
  await menu(page, "A-02 · Lamia C.", "Change Length");
  await expect(dialog.getByRole("status")).toHaveText("No other booking overlaps.");
  await dialog.getByRole("slider").focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("status")).toHaveText(/^Overlaps with A-03 at .+ Someone may have to wait\.$/);
  await dialog.getByRole("button", { name: "Save Length" }).click();
  await expect(row(page, "A-02")).toContainText("45 min visit");

  // The form knows too: a time after A-02 starts can now overlap it.
  await form.getByText("Appointment", { exact: true }).click();
  await expect(form.getByRole("status")).toHaveText("Slide to choose. Bars are other bookings.");
  for (let i = 0; i < 40 && !(await form.getByRole("button", { name: "5 minutes earlier" }).isDisabled()); i++) {
    if (/^Overlaps with A-02/.test((await form.getByRole("status").textContent()) ?? "")) break;
    await form.getByRole("button", { name: "5 minutes earlier" }).click();
  }
  await expect(form.getByRole("status")).toHaveText(/^Overlaps with A-02 at .+/);

  // The time rolls like the other numbers, and other bookings carry their token.
  const clock = () => form.locator("number-flow-react").evaluateAll((all) =>
    all.map((e) => (e as unknown as { _data?: { valueAsString: string } })._data?.valueAsString));
  const ruler = form.getByRole("slider", { name: "Appointment time" });
  const [hour, minute] = /(\d+):(\d+)/.exec((await ruler.getAttribute("aria-valuetext"))!)!.slice(1);
  expect((await clock()).join(" ")).toContain(`${hour} ${minute}`);
  await expect(ruler.getByText("A-03", { exact: true })).toBeAttached();

  // Back to the usual time.
  await menu(page, "W-07 · Rima S.", "Change Length");
  await dialog.getByRole("slider").focus();
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowLeft");
  await dialog.getByRole("button", { name: "Save Length" }).click();
  await expect(row(page, "W-07")).not.toContainText("min visit");
  expect((await db.query("select minutes from customers where token = 'W-07'")).rows).toEqual([{ minutes: null }]);
});

test("on a small laptop each booking time stays on one line", async ({ page }) => {
  for (const width of [1024, 1100, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/staff");
    const height = await row(page, "A-02").getByText(/^Appointment · /).evaluate((e) => e.getBoundingClientRect().height);
    expect(height, `${width}px`).toBeLessThan(26);
  }
});

test("light on every device, also when the device is set to dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/staff");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(239, 236, 230)");
});

test("the chair timer ticks every second and shows the whole visit", async ({ page }) => {
  await page.goto("/staff");
  const chair = page.locator("li", { hasText: "Nabila S." });
  await expect(chair).toContainText("5 min"); // called 5 minutes ago
  await expect(chair).toContainText("26 min"); // walked in 26 minutes ago
  const digits = () => chair.locator("number-flow-react").evaluateAll((all) =>
    all.map((e) => (e as unknown as { _data?: { valueAsString: string } })._data?.valueAsString).join(":"));
  const seen = new Set<string>();
  const until = Date.now() + 5300;
  while (Date.now() < until) {
    seen.add(await digits());
    await page.waitForTimeout(100);
  }
  // Six or seven values in 5.3 seconds. One may be missed on a busy machine.
  expect(seen.size).toBeGreaterThanOrEqual(5);
  expect(seen.size).toBeLessThanOrEqual(7);
});

for (const part of ["screens", "dialogs"] as const) {
  test(`accessibility and layout, ${part}`, async ({ page }) => {
    const scheme = "light";
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const check = async (name: string) => {
      await page.waitForTimeout(350);
      await page.screenshot({ path: `test-results/shots/${scheme}-${name}.png` });
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.failureSummary?.split("\n")[1]}`)}`)).toEqual([]);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} sideways scroll`).toBeLessThanOrEqual(0);
    };
    if (part === "screens") for (const [device, width, height] of [["phone", 375, 812], ["tablet", 820, 1180], ["laptop", 1280, 860], ["tv", 1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("/staff");
      await check(`staff-${device}`);
      const small = await page.locator("button:visible, a:visible").evaluateAll((all) =>
        all.filter((e) => { const b = e.getBoundingClientRect(); return b.height < 43.5 || b.width < 43.5; }).map((e) => e.getAttribute("aria-label") ?? e.textContent));
      expect.soft(small, `${device} small targets`).toEqual([]);
      await page.goto("/queue?token=W-04");
      await check(`public-${device}`);
    }
    if (part === "screens") return;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/staff");
    await addForm(page).getByText("Appointment", { exact: true }).click();
    await check("time-slider");
    await finishFirst(page);
    await expect(page.getByText("Chair 1 is free")).toBeVisible();
    await dragTo(page, row(page, "A-01"), () => page.locator("li", { hasText: "Chair 1 is free" }));
    await page.screenshot({ path: `test-results/shots/${scheme}-dragging.png` });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.getByRole("button", { name: "Settings" }).click();
    await check("settings");
    await page.keyboard.press("Escape");
    await menu(page, "W-05 · Mitu R.", "Call Now");
    await check("out-of-turn");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "More for A-03 · Sadia R." }).click();
    await check("menu");
  });
}

test("larger text does not break the phone layout", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/staff", "/queue?token=W-04"]) {
    await page.goto(path);
    await page.addStyleTag({ content: "html{font-size:150%}" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/shots/large${path.slice(0, 6).replace("/", "-")}.png` });
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
