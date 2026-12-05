import { buildExcessWhatsAppMessage } from "./excessWhatsAppMessage"

const papaya = {
  batchId: "a",
  plantId: "p",
  subtypeId: "s",
  plantName: "Papaya",
  subtypeName: "15 no",
  sowingDate: "22-09-2026",
  plantReadyDate: "27-10-2026",
  plantsSowed: 34080,
  covered: 27881,
  excess: 6199,
}

const later = {
  ...papaya,
  batchId: "b",
  sowingDate: "07-10-2026",
  plantReadyDate: "16-11-2026",
  excess: 46080,
}

test("message is the plant, then ready date and excess", () => {
  const text = buildExcessWhatsAppMessage([
    {
      batchId: "c",
      plantId: "w",
      plantName: "Watermelon",
      subtypeName: "Impact",
      sowingDate: "2026-10-24",
      plantReadyDate: "2026-11-11",
      excess: 1040,
    },
    {
      batchId: "d",
      plantId: "w",
      plantName: "Watermelon",
      subtypeName: "Prachand",
      sowingDate: "2026-10-22",
      plantReadyDate: "2026-10-27",
      excess: 2000,
    },
  ])
  expect(text).toBe("*Watermelon*\nPrachand · 27/10 = 2,000\nImpact · 11/11 = 1,040")
  expect(text).not.toContain("orders")
})

test("same variety and ready date adds the excess", () => {
  const text = buildExcessWhatsAppMessage([
    papaya,
    { ...papaya, batchId: "a2", excess: 1000 },
  ])
  expect(text).toBe("*Papaya*\n15 no · 27/10 = 7,199")
})

test("Marathi uses the crop and variety names", () => {
  const text = buildExcessWhatsAppMessage(
    [
      {
        batchId: "c",
        plantId: "w",
        plantName: "Watermelon",
        subtypeName: "Impact",
        plantReadyDate: "2026-11-11",
        excess: 1040,
      },
    ],
    "mr"
  )
  expect(text).toBe("*टरबूज*\nइम्पॅक्ट · ११/११ = १,०४०")
})

test("one variety stays together, dates in order", () => {
  const text = buildExcessWhatsAppMessage(
    [
      { batchId: "1", plantId: "m", plantName: "Muskmelon", subtypeName: "Vijay", plantReadyDate: "2026-07-29", excess: 15498 },
      { batchId: "2", plantId: "m", plantName: "Muskmelon", subtypeName: "Layalpur", plantReadyDate: "2026-10-06", excess: 922 },
      { batchId: "3", plantId: "m", plantName: "Muskmelon", subtypeName: "Vijay", plantReadyDate: "2026-11-03", excess: 200 },
      { batchId: "4", plantId: "m", plantName: "Muskmelon", subtypeName: "Layalpur", plantReadyDate: "2026-11-05", excess: 910 },
    ],
    "mr"
  )
  expect(text).toBe(
    ["*खरबूज*", "विजय · २९/०७ = १५,४९८", "विजय · ०३/११ = २००", "लायलपूर · ०६/१० = ९२२", "लायलपूर · ०५/११ = ९१०"].join("\n")
  )
})

test("a deselected sowing is omitted", () => {
  const text = buildExcessWhatsAppMessage([later])
  expect(text).toContain("15 no · 16/11 = 46,080")
  expect(text).not.toContain("27/10")
})
