import {expect,test,type Page} from "@playwright/test";
import {trustedCiBuildCommit} from "../../src/ui/buildProvenance";

declare const process:{env:Record<string,string|undefined>};
async function launchChapterV(page:Page,route:"independent"|"corporate"){
  await page.goto("./");
  await page.getByRole("button",{name:"Chapter Playtest",exact:true}).click();
  const picker=page.getByRole("dialog",{name:"Chapter Playtest"});
  await picker.getByRole("combobox",{name:"Starting chapter"}).selectOption("v");
  await picker.getByRole("combobox",{name:"Recipient route"}).selectOption(route);
  await expect(picker.getByText("Start at M16",{exact:true})).toBeVisible();
  await picker.getByRole("button",{name:"Start Chapter Playtest"}).click();
  await expect(page.getByRole("button",{name:"Start Chapter V · The Isolation Log"})).toBeVisible();
}

async function startM16(page:Page){
  await page.getByRole("button",{name:"Start Chapter V · The Isolation Log"}).press("Enter");
  await expect(page.getByRole("heading",{name:"Open the Bypass"})).toBeFocused();
  await expect(page.getByText("OPERATIONS CONSOLE // M16",{exact:true})).toBeVisible();
  await expect(page.getByText("Block · 0 of 30 simulation ticks")).toBeVisible();
  await expect(page.getByRole("region",{name:"Operations objectives"}).locator(".mission-values"))
    .toBeInViewport({ratio:0.95});
}

test("Chapter V Corporate direct start stays paused and restores its service ticket on compact",async({page})=>{
  await page.setViewportSize({width:430,height:860});
  await launchChapterV(page,"corporate");
  await expect(page.getByText("Tick 2166 · PAUSED",{exact:true})).toBeVisible();
  await expect(page.getByTestId("cash")).toHaveText("8622.65 Cr");
  await startM16(page);
  await expect(page.getByText("Tick 2166 · PAUSED",{exact:true})).toBeVisible();
  const request=page.getByRole("button",{name:"Read Isolation Log · Corporate service ticket"});
  await request.press("Enter");
  const dialog=page.getByRole("dialog",{name:"Chapter V Transmission"});
  await expect(dialog.getByRole("heading",{name:"CORPORATE OPERATIONS // ISOLATION LOG SERVICE TICKET"})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(request).toBeFocused();
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByRole("heading",{name:"Open the Bypass"})).toBeVisible();
  await expect(request).toBeVisible();
  await page.getByRole("button",{name:"Reset Chapter Playtest"}).click();
  await page.getByRole("button",{name:"Restore checkpoint"}).click();
  await expect(page.getByRole("button",{name:"Start Chapter V · The Isolation Log"})).toBeVisible();
  await expect(page.getByText("Tick 2166 · PAUSED",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Return to Campaign"}).click();
  await expect(page.getByTestId("cash")).toHaveText("300.00 Cr");
  await expect(page.getByRole("button",{name:"Skip Introduction"})).toBeVisible();
});

test("Chapter V Independent recorder and archive survive reload on either side of reward",async({page})=>{
  test.setTimeout(60000);
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await launchChapterV(page,"independent");
  await expect(page.getByText("Tick 2201 · PAUSED",{exact:true})).toBeVisible();
  await expect(page.getByTestId("cash")).toHaveText("8384.25 Cr");
  await page.getByRole("button",{name:/Local playtest/}).click();
  await page.getByTestId("start-playtest").click();
  await startM16(page);
  await expect(page.getByRole("button",{name:"Read Isolation Log · Maintenance transmission"})).toBeVisible();
  const briefing=page.getByRole("button",{name:"Briefing",exact:true});
  await briefing.press("Enter");
  const brief=page.getByRole("dialog",{name:"Mission Briefing"});
  await expect(brief).toContainText("produce and sell 5 gears and 6 circuits");
  await page.keyboard.press("Escape");
  await expect(briefing).toBeFocused();
  await page.getByRole("combobox",{name:"Simulation speed"}).selectOption("2");
  const run=page.getByRole("button",{name:"▶ Run"});
  const pause=page.getByRole("button",{name:/Pause$/});
  await run.click();
  await page.clock.runFor(14_500);
  await expect(page.getByText("Block · 29 of 30 simulation ticks")).toBeVisible();
  await page.clock.runFor(500);
  await expect(page.getByRole("heading",{name:"Hold the Channel"})).toBeVisible();
  await expect(page.getByText(/Block · 0 of 30 .*Qualifying blocks · 0 \/ 2 consecutive/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Read First Isolation Log Entry"})).toBeVisible();
  await pause.click();

  const canvas=page.getByTestId("factory-board").locator("canvas");
  const bounds=await canvas.boundingBox();
  if(!bounds)throw new Error("Expected game canvas before changing gear branch.");
  const x=bounds.x+bounds.width*3.5/12;
  const y=bounds.y+bounds.height*4.5/12;
  await page.getByRole("button",{name:/^Demolish/}).first().click();
  page.once("dialog",dialog=>dialog.accept());
  await page.mouse.click(x,y);
  await page.getByRole("button",{name:/^Mechanical Assembler/}).click();
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-18,y);
  await page.mouse.up();
  await expect(page.getByTestId("cash")).toHaveText("8690.60 Cr");

  await run.click();
  await page.clock.runFor(30_000);
  await expect(page.getByText(/Qualifying blocks · 1 \/ 2 consecutive/)).toBeVisible();
  await page.clock.runFor(14_500);
  await expect(page.getByText(/Block · 29 of 30 .*Qualifying blocks · 1 \/ 2 consecutive/)).toBeVisible();
  await pause.click();
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByText(/Block · 29 of 30 .*Qualifying blocks · 1 \/ 2 consecutive/)).toBeVisible();
  const archive=page.getByRole("button",{name:"Archive",exact:true});
  await archive.click();
  const archiveDialog=page.getByRole("dialog",{name:"Transmission Archive"});
  await expect(archiveDialog.getByRole("button",{name:"Recovered Isolation Log",exact:true})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await run.click();
  await page.clock.runFor(1000);
  await expect(page.getByRole("heading",{name:"The Isolation Log Complete"})).toBeVisible();
  await expect(page.getByTestId("save-status")).toHaveText("Saved");
  await pause.click();
  await page.reload();
  await expect(page.getByText("Return to free play. The recovered isolation log is in the archive.")).toBeVisible();
  await archive.press("Enter");
  const reportButton=archiveDialog.getByRole("button",{name:"Recovered Isolation Log",exact:true});
  await expect(reportButton).toHaveCount(1);
  await reportButton.click();
  const dispatch=page.getByRole("dialog",{name:"Chapter V Transmission"});
  await expect(dispatch).toContainText("I isolated the downstream line.");
  await dispatch.getByRole("button",{name:"Next Transmission"}).click();
  await expect(dispatch).toContainText("It is still sealed.");
  await page.keyboard.press("Escape");
  await expect(archive).toBeFocused();

  const download=page.waitForEvent("download");
  await page.getByTestId("export-playtest").click();
  const stream=await (await download).createReadStream();
  const chunks:string[]=[];
  for await(const chunk of stream)chunks.push(chunk.toString("utf8"));
  expect(JSON.parse(chunks.join(""))).toMatchObject({
    format:"sector-nine-playtest-v1",
    buildCommit:trustedCiBuildCommit(process.env.GITHUB_ACTIONS,process.env.GITHUB_SHA),
    schemaVersion:5,missionRuleVersion:5,
    sessionOrigin:{kind:"chapter-playtest",chapter:"V",startingMission:"M16",checkpointId:"v-independent",
      checkpointTick:2201,recipientRoute:"independent"},
    chapterVTransitions:[
      {type:"stage_started",mission:"M16",tick:2201,route:"independent"},
      {type:"stage_completed",mission:"M16",tick:2231,route:"independent"},
      {type:"stage_started",mission:"M17",tick:2231,route:"independent"},
      {type:"stage_completed",mission:"M17",tick:2321,route:"independent"},
    ],
  });
});
