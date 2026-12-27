import {
  buildPacketsToSowMessage,
  buildSowNeededMessage,
  filterBundlesBySowDays,
  withinSowDays,
} from "./sowingPacketsToSowMessage"

const card = {
  plantName: "Watermelon",
  subtypeName: "Prachand",
  totalPlantsToSowRaw: 6200,
}

test("to-do sowing message outputs लागवड झाली पाहिजे without post-sowing slip lines", () => {
  const text = buildPacketsToSowMessage({
    card,
    rows: [
      {
        orderNumber: "3567",
        numberOfPlants: 5000,
        daysUntilSow: -3,
        slotStartDay: "01-11-2026",
        slotEndDay: "07-11-2026",
        subtypeName: "Prachand",
      },
    ],
  })

  expect(text).toContain("*लागवड झाली पाहिजे*")
  expect(text).toMatch(/दि\. \d{2}\/\d{2}\/\d{2}/)
  expect(text).toContain("प्रचंड - 5,600")
  expect(text.indexOf("प्रचंड - 5,600")).toBeLessThan(text.indexOf("────────"))
  expect(text.indexOf("────────")).toBeLessThan(text.indexOf("*टरबूज*"))
  expect(text).toContain("*टरबूज*")
  expect(text).toContain("*प्रचंड* — *5,600* (+12%)")
  expect(text).toContain("#3567 · 5,600 · 01 Nov → 07 Nov · 3 दिवस उशीर झाला आहे")
  expect(text).not.toContain("aajchi (सॉइंग,सोईंग)")
  expect(text).not.toContain("सोईंग झाली")
})

test("sowing-needed section matches the crop / variety / order layout", () => {
  const text = buildSowNeededMessage({
    bundles: [
      {
        card: { plantName: "Muskmelon", subtypeName: "Layalpur", plantId: "m1", subtypeId: "ml1" },
        rows: [
          {
            orderNumber: "4806",
            numberOfPlants: 13000,
            daysUntilSow: -2,
            slotStartDay: "06-12-2026",
            slotEndDay: "06-12-2026",
          },
        ],
      },
      {
        card: { plantName: "Watermelon", subtypeName: "Bhujang", plantId: "w1", subtypeId: "wb" },
        rows: [
          { orderNumber: "4848", numberOfPlants: 9000, daysUntilSow: 1, slotStartDay: "08-12-2026", slotEndDay: "08-12-2026" },
        ],
      },
      {
        card: { plantName: "Watermelon", subtypeName: "Ganraj_555", plantId: "w1", subtypeId: "wg" },
        rows: [
          { orderNumber: "4857", numberOfPlants: 7800, daysUntilSow: -2, slotStartDay: "06-12-2026", slotEndDay: "06-12-2026" },
        ],
      },
    ],
  })

  expect(text).toContain("*लागवड झाली पाहिजे*")
  expect(text).toContain("खरबूज लायलपूर - 14,560")
  expect(text).toContain("टरबूज Bhujang - 10,080")
  expect(text).toContain("टरबूज Ganraj_555 - 8,736")
  expect(text.indexOf("खरबूज लायलपूर - 14,560")).toBeLessThan(text.indexOf("────────"))
  expect(text.indexOf("────────")).toBeLessThan(text.indexOf("*खरबूज*"))
  expect(text).toContain("*खरबूज*\nएकूण *14,560* रोपे · 1 वाण")
  expect(text).toContain("*लायलपूर* — *14,560* (+12%)\n#4806 · 14,560 · 06 Dec · 2 दिवस उशीर झाला आहे")
  expect(text).toContain("────────")
  expect(text).toContain("*टरबूज*\nएकूण *18,816* रोपे · 2 वाण")
  expect(text).toContain("#4848 · 10,080 · 08 Dec")
  expect(text).toContain("#4857 · 8,736 · 06 Dec · 2 दिवस उशीर झाला आहे")
  expect(text).not.toContain("Delivery window:")
  expect(text.indexOf("Bhujang")).toBeLessThan(text.indexOf("Ganraj_555"))
})

test("each order keeps its own delivery date instead of one shared window", () => {
  const text = buildSowNeededMessage({
    bundles: [
      {
        card: { plantName: "Papaya", subtypeName: "Red Lady", plantId: "p", subtypeId: "s" },
        rows: [
          {
            orderNumber: "4009",
            numberOfPlants: 2600,
            daysUntilSow: -6,
            deliveryDate: "2026-11-25T18:30:00.000Z",
            slotStartDay: "16-11-2026",
            slotEndDay: "22-11-2026",
          },
          {
            orderNumber: "4800",
            numberOfPlants: 2600,
            daysUntilSow: 23,
            deliveryDate: "2026-12-24T18:30:00.000Z",
            slotStartDay: "16-11-2026",
            slotEndDay: "22-11-2026",
          },
        ],
      },
    ],
  })

  expect(text).toContain("#4009 · 2,990 · 26 Nov · 6 दिवस उशीर झाला आहे")
  expect(text).toContain("#4800 · 2,990 · 25 Dec")
  expect(text).not.toContain("#4800 · 2,990 · 25 Dec ·")
  expect(text).not.toContain("16 Nov")
  expect(text).not.toContain("26 Nov → 25 Dec")
})

test("card gap with no order id is left out of the message", () => {
  const text = buildPacketsToSowMessage({
    card: { ...card, excessPlants: 800, shedName: "12" },
    lang: "en",
    rows: [],
  })
  expect(text).toBe("")
})

test("Muskmelon uses 12%, Papaya 15 no uses 40%, other plants use 15%", () => {
  const melon = buildPacketsToSowMessage({
    card: { plantName: "Muskmelon", subtypeName: "Vijay" },
    lang: "en",
    rows: [{ orderNumber: "92", numberOfPlants: 1000, daysUntilSow: -2 }],
  })
  const papaya = buildPacketsToSowMessage({
    card: { plantName: "Papaya", subtypeName: "15 no" },
    lang: "en",
    rows: [{ orderNumber: "90", numberOfPlants: 1000, daysUntilSow: -1 }],
  })
  const chilli = buildPacketsToSowMessage({
    card: { plantName: "Chilli", subtypeName: "Impact" },
    lang: "en",
    rows: [{ orderNumber: "91", numberOfPlants: 1000, daysUntilSow: 2 }],
  })
  expect(melon).toContain("Vijay - 1,120")
  expect(melon).toContain("*Vijay* — *1,120* (+12%)")
  expect(papaya).toContain("15 no - 1,400")
  expect(papaya).toContain("*15 no* — *1,400* (+40%)")
  expect(chilli).toContain("Impact - 1,150")
  expect(chilli).toContain("*Impact* — *1,150* (+15%)")
})

test("day window keeps overdue and today, and drops later orders", () => {
  expect(withinSowDays({ daysUntilSow: -4 }, 0)).toBe(true)
  expect(withinSowDays({ daysUntilSow: 0 }, 0)).toBe(true)
  expect(withinSowDays({ daysUntilSow: 1 }, 0)).toBe(false)
  expect(withinSowDays({ daysUntilSow: 3 }, 3)).toBe(true)
  expect(withinSowDays({ daysUntilSow: 4 }, 3)).toBe(false)
  expect(withinSowDays({}, 0)).toBe(true)

  const [bundle] = filterBundlesBySowDays(
    [
      {
        orders: [
          { orderNumber: "1", daysUntilSow: -2 },
          { orderNumber: "2", daysUntilSow: 0 },
          { orderNumber: "3", daysUntilSow: 5 },
        ],
      },
    ],
    0
  )
  expect(bundle.orders.map((row) => row.orderNumber)).toEqual(["1", "2"])
})

test("excess items append अतिरिक्त लागवड block", () => {
  const text = buildSowNeededMessage({
    bundles: [],
    excessItems: [{ plantName: "Watermelon", subtypeName: "Sweet Angel", packets: 5 }],
  })
  expect(text).toContain("*अतिरिक्त लागवड (Excess Sowing)*")
  expect(text).toContain("टरबूज — स्वीट एंजल: *5 pkt*")
})
