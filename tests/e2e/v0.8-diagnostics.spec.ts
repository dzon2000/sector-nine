import {expect,test} from "@playwright/test";

test("diagnostics overlay is opt-in, legible, and does not change board geometry",async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto("/");
  await page.getByRole("button",{name:"Skip Introduction"}).click();
  const board=page.getByTestId("factory-board");
  const before=await board.boundingBox();
  if(!before)throw new Error("Factory board has no layout bounds");
  const toggle=page.getByRole("checkbox",{name:"Factory diagnostics overlay"});
  await expect(toggle).not.toBeChecked();
  await expect(page.getByLabel("Factory diagnostics legend")).toHaveCount(0);
  await toggle.check();
  const legend=page.getByLabel("Factory diagnostics legend");
  await expect(legend).toBeVisible();
  await expect(legend).toContainText("Power denied");
  const after=await board.boundingBox();
  expect(after?.width).toBeCloseTo(before.width,0);
  expect(after?.height).toBeCloseTo(before.height,0);
  expect(after?.width).toBeCloseTo(532,0);
  const footer=await page.locator(".app>footer").boundingBox();
  expect(footer).not.toBeNull();
  expect(after!.y+after!.height).toBeLessThanOrEqual(footer!.y);
  const legendStyle=await legend.evaluate(el=>({color:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor}));
  expect(legendStyle.color).toBe("rgb(242, 238, 226)");
  expect(legendStyle.bg).not.toBe("rgba(0, 0, 0, 0)");
  await toggle.uncheck();
  await expect(legend).toHaveCount(0);
});

test("compact viewport keeps diagnostics control and board inside the screen",async({page})=>{
  await page.setViewportSize({width:430,height:860});
  await page.goto("/");
  await page.getByRole("button",{name:"Skip Introduction"}).click();
  const board=page.getByTestId("factory-board");
  const toggle=page.getByRole("checkbox",{name:"Factory diagnostics overlay"});
  await toggle.check();
  await expect(page.getByLabel("Factory diagnostics legend")).toBeVisible();
  const bounds=await board.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeGreaterThan(300);
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(430);
  await toggle.focus();
  await expect(toggle).toBeFocused();
});
