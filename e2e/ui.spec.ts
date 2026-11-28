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

test.describe("saving presets", () => {
  test("Save is off for a factory preset", async ({ page }) => {
    await openConnected(page);
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  });

  test("saves as a new preset in a new bank, then saves over it", async ({ page, request }) => {
    await openConnected(page);
    await page.getByRole("button", { name: "Save as" }).click();
    const dialog = page.getByRole("dialog", { name: "Save preset" });
    await dialog.getByRole("combobox", { name: "Bank" }).fill("My Rig");
    await dialog.getByRole("textbox", { name: "Preset name" }).fill("Clean test");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Clean test");
    await expect(page.getByText("My Rig ·")).toBeVisible();
    await expect(page.getByRole("button", { name: "Clean test" })).toHaveAttribute("aria-current", "true");
    expect(await lastCall(request, "save_preset")).toEqual({ method: "save_preset", params: ["My Rig", "Clean test"] });

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => lastCall(request, "save_current")).toEqual({ method: "save_current", params: [] });
    await expect(page.getByText("Saved Clean test")).toBeVisible();
  });

  test("warns before replacing an existing preset and offers only writable banks", async ({ page }) => {
    await openConnected(page);
    await page.getByRole("button", { name: "Save as" }).click();
    const dialog = page.getByRole("dialog", { name: "Save preset" });
    await dialog.getByRole("combobox", { name: "Bank" }).click();
    await expect(page.getByRole("option", { name: "Scratchpad" })).toBeVisible();
    await expect(page.getByRole("option", { name: "Musiclab" })).toHaveCount(0);
    await page.getByRole("option", { name: "Scratchpad" }).click();
    await dialog.getByRole("textbox", { name: "Preset name" }).fill("livebuffer1");
    await expect(dialog.getByText("Replaces the existing preset livebuffer1 in Scratchpad.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Replace" })).toBeVisible();
  });
});

test.describe("effect controls", () => {
  test("opens an effect and turns one of its controls", async ({ page, request }) => {
    await openConnected(page);
    await page.getByRole("button", { name: "Chorus Mono controls" }).click();
    const level = page.getByRole("slider", { name: "Chorus Mono Level" });
    await expect(level).toBeVisible();
    await expect(page.getByRole("slider", { name: "Chorus Mono Dry/Wet" })).toBeVisible();
    await level.focus();
    await page.keyboard.press("End");
    await expect.poll(() => lastCall(request, "set")).toEqual({ method: "set", params: ["chorus_mono.level", 1] });
  });

  test("log-scale controls cover their full range", async ({ page, request }) => {
    await openConnected(page);
    await page.getByRole("button", { name: "WaveSharper controls" }).click();
    const hiPass = page.getByRole("slider", { name: "WaveSharper Hi Pass" });
    await hiPass.focus();
    await page.keyboard.press("End");
    await expect.poll(() => lastCall(request, "set")).toEqual({ method: "set", params: ["distortion2.Hfreq", 2000] });
    await page.keyboard.press("Home");
    await expect.poll(() => lastCall(request, "set")).toEqual({ method: "set", params: ["distortion2.Hfreq", 20] });
    await expect(page.getByLabel("WaveSharper Hi Pass value")).toHaveText("20");
  });

  test("the on/off switch does not open or close the controls", async ({ page }) => {
    await openConnected(page);
    await page.getByRole("checkbox", { name: "Chorus Mono" }).click();
    await expect(page.getByRole("slider", { name: "Chorus Mono Level" })).toBeHidden();
  });
});
