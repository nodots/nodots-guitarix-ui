import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const ENGINE = "http://127.0.0.1:7700";

interface Call {
  method: string;
  params: unknown[];
}

async function calls(request: APIRequestContext): Promise<Call[]> {
  const res = await request.get(`${ENGINE}/calls`);
  // the fake engine's /calls returns its call log as JSON
  return (await res.json()) as Call[];
}

async function lastCall(request: APIRequestContext, method: string): Promise<Call | undefined> {
  return (await calls(request)).filter((c) => c.method === method).at(-1);
}

async function openConnected(page: Page) {
  await page.goto("/");
  await expect(page.getByLabel("Engine Connected")).toBeVisible();
  await expect(page.getByRole("list", { name: "Effects rack" }).getByText("Chorus Mono")).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await request.post(`${ENGINE}/reset`);
});

test("shows the current preset and its bank", async ({ page }) => {
  await openConnected(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Clean - House of the Rising Sun");
  const presets = page.getByRole("list", { name: "Presets in bank" });
  await expect(presets.getByRole("button", { name: "Clean - House of the Rising Sun" })).toHaveAttribute("aria-current", "true");
});

test("loads a preset when it is tapped", async ({ page, request }) => {
  await openConnected(page);
  await page.getByRole("button", { name: "Acoustic - Angie" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Acoustic - Angie");
  expect(await lastCall(request, "setpreset")).toEqual({ method: "setpreset", params: ["Musiclab", "Acoustic - Angie"] });
});

test("switches an effect off and on", async ({ page, request }) => {
  await openConnected(page);
  const chorus = page.getByRole("checkbox", { name: "Chorus Mono" });
  const before = await chorus.isChecked();
  await chorus.click();
  await expect(chorus).toBeChecked({ checked: !before });
  await expect.poll(() => lastCall(request, "set")).toEqual({ method: "set", params: ["chorus_mono.on_off", before ? 0 : 1] });
});

test("selects a cabinet", async ({ page, request }) => {
  await openConnected(page);
  await page.getByRole("checkbox", { name: "Cabinet on" }).check();
  await page.getByRole("combobox", { name: "Cabinet" }).click();
  await page.getByRole("option", { name: "2x12" }).click();
  await expect.poll(() => lastCall(request, "set")).toEqual({ method: "set", params: ["cab.select", 1] });
});

test("caps master volume at -6 dB", async ({ page, request }) => {
  await openConnected(page);
  const master = page.getByRole("slider", { name: "Master" });
  await master.focus();
  await page.keyboard.press("End");
  await expect(master).toHaveAttribute("aria-valuenow", "-6");
  await expect.poll(() => lastCall(request, "set")).toEqual({ method: "set", params: ["amp.out_master", -6] });
});

test("shows the note while the tuner is on", async ({ page, request }) => {
  await openConnected(page);
  await page.getByRole("checkbox", { name: "Tuner" }).check();
  await expect(page.getByLabel("Note")).toHaveText("A2");
  await expect(page.getByLabel("Tuner reading")).toHaveText("+6 cents · 110.4 Hz");
  expect(await lastCall(request, "switch_tuner")).toEqual({ method: "switch_tuner", params: [1] });
});

test("shows output levels from float meters only", async ({ page, request }) => {
  await openConnected(page);
  await expect(page.getByText("-12.0 dB").first()).toBeVisible();
  const ids = new Set((await calls(request)).filter((c) => c.method === "get_updates").flatMap((c) => c.params));
  expect([...ids].sort()).toEqual(["maxlevel.left", "maxlevel.right"]);
});

test("mutes the engine", async ({ page, request }) => {
  await openConnected(page);
  await page.getByRole("button", { name: "Mute" }).click();
  await expect(page.getByRole("button", { name: "Mute" })).toHaveAttribute("aria-pressed", "true");
  expect(await lastCall(request, "setstate")).toEqual({ method: "setstate", params: ["stopped"] });
});

test("reconnects after the engine drops the connection", async ({ page, request }) => {
  await openConnected(page);
  await request.post(`${ENGINE}/reset`);
  await expect(page.getByLabel("Engine Connected")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Clean - House of the Rising Sun");
});
