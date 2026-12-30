import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

test("keyboard, responsive layout and accessibility on public and private pages", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const check = async (path: string) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (path === "/prompts/editor") await expect(page.locator("#diff table")).toBeVisible();
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 840 });
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect
        .soft(
          violations
            .filter((v) => v.impact === "critical" || v.impact === "serious")
            .map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])]),
          path + " at " + width,
        )
        .toEqual([]);
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth), path)
        .toBeLessThanOrEqual(width);
    }
  };
  await check("/");
  await check("/setup");
  const create = async (path: string, data: object) => {
    const response = await page.request.post(baseURL + "/api/" + path, { data });
    expect(response.status()).toBe(201);
  };
  await create("auth/setup", { email: "editor@example.test", name: "Editor", password: randomUUID() });
  await create("prompts", { key: "editor", name: "Editor prompt" });
  for (const n of [1, 2])
    await create("prompts/editor/versions", {
      content: "line " + n + "\n" + "x".repeat(200),
      message: "Style " + n,
    });
  await create("prompts/editor/deployments", { env: "production", version: 2 });
  for (const path of [
    "/prompts",
    "/prompts/new",
    "/prompts/editor",
    "/settings/keys",
    "/settings/team",
    "/audit",
  ])
    await check(path);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await check("/login");
  expect(errors).toEqual([]);
});
