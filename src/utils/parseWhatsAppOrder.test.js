import {
  matchPerson,
  matchPlant,
  parseWhatsAppOrder,
  placeSearchQueries,
  resolvePlaces,
} from "./parseWhatsAppOrder"

const NOW = new Date(2026, 10, 23)

const PLACES = [
  { type: "district", name: "Jalgaon", state: "Maharashtra" },
  { type: "taluka", name: "Dharangaon", district: "Jalgaon", state: "Maharashtra" },
  { type: "taluka", name: "Chopda", district: "Jalgaon", state: "Maharashtra" },
  { type: "taluka", name: "Jamner", district: "Jalgaon", state: "Maharashtra" },
  { type: "taluka", name: "Chalisgaon", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Sonwad Kh", taluka: "Dharangaon", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Sonwad Bk", taluka: "Dharangaon", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Sanpule", taluka: "Chopda", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Manjrod", taluka: "Jalgaon", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Varthan", taluka: "Chalisgaon", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Chincholi", taluka: "Jamner", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Chincholi", taluka: "Amalner", district: "Jalgaon", state: "Maharashtra" },
  { type: "village", name: "Mangrul", taluka: "Chopda", district: "Jalgaon", state: "Maharashtra" },
]

const PLANTS = [
  {
    id: "banana",
    name: "Banana",
    subtypes: [
      { id: "g9", name: "G-9" },
      { id: "g8", name: "G-8" },
    ],
  },
  {
    id: "melon",
    name: "Watermelon",
    subtypes: [
      { id: "b1", name: "B1" },
      { id: "sugar", name: "Sugar Baby" },
    ],
  },
]

const DEALERS = [
  { id: "yatin", name: "Yatin Thakare" },
  { id: "yatin-more", name: "Yatin More" },
]
const SALES = [{ id: "bhujang", name: "Bhujang Patil" }]

const day = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]

describe("parseWhatsAppOrder", () => {
  test("watermelon english lines", () => {
    const parsed = parseWhatsAppOrder(
      `Rahul bhanudas patil
Manjrod
Watermelon
31000 plants seamons b1 bhujang 2.50/-
05/11/26
9425939572`,
      { now: NOW }
    )
    expect(parsed.phone).toBe("9425939572")
    expect(parsed.name).toBe("Rahul bhanudas patil")
    expect(parsed.quantity).toBe("31000")
    expect(parsed.rate).toBe("2.50")
    expect(parsed.plantHint).toBe("watermelon")
    expect(parsed.subtypeHint).toBe("B1")
    expect(parsed.personRole).toBe("sales")
    expect(parsed.personName.toLowerCase()).toBe("bhujang")
    expect(day(parsed.deliveryDate)).toEqual([2026, 11, 5])

    const place = resolvePlaces(parsed, PLACES)
    expect(place.village.name).toBe("Manjrod")
    expect(place.needsVillageChoice).toBe(false)

    const plant = matchPlant(parsed, PLANTS)
    expect(plant.plantName).toBe("Watermelon")
    expect(plant.subtypeName).toBe("B1")

    const person = matchPerson(parsed, DEALERS, SALES)
    expect(person.id).toBe("bhujang")
    expect(person.role).toBe("sales")
  })

  test("marathi banana with khurd and dealer", () => {
    const parsed = parseWhatsAppOrder(
      `शेतकऱ्याचे नाव - भूषण निळकंठेश्वर चौधरी.
 पत्ता- मु पोस्ट - सोनवद खुर्द, तालुका धरणगाव जिल्हा जळगाव.
 शेतकऱ्याचा मोबाईल नंबर -9921583848
G9-2500
 ऍडव्हान्स पेमेंट-2000
 डिलिव्हरी डेट -25/11/2026.
 डीलर -यतीन ठाकरे ( गुरुकृपा सेल्स मंगरूळ )`,
      { now: NOW }
    )
    expect(parsed.name).toBe("भूषण निळकंठेश्वर चौधरी")
    expect(parsed.phone).toBe("9921583848")
    expect(parsed.quantity).toBe("2500")
    expect(parsed.advance).toBe("2000")
    expect(parsed.plantHint).toBe("banana")
    expect(parsed.subtypeHint).toBe("G-9")
    expect(parsed.personRole).toBe("dealer")
    expect(day(parsed.deliveryDate)).toEqual([2026, 11, 25])

    const place = resolvePlaces(parsed, PLACES)
    expect(place.village.name).toBe("Sonwad Kh")
    expect(place.taluka).toBe("Dharangaon")
    expect(place.district).toBe("Jalgaon")
    expect(place.needsVillageChoice).toBe(false)
    expect(place.village.name).not.toBe("Mangrul")

    const plant = matchPlant(parsed, PLANTS)
    expect(plant.plantId).toBe("banana")
    expect(plant.subtypeId).toBe("g9")

    const person = matchPerson(parsed, DEALERS, SALES)
    expect(person.id).toBe("yatin")
  })

  test("subtype only, chincholi under jamner", () => {
    const parsed = parseWhatsAppOrder(
      `Ganesh vinod patil.
Chincholi, ta - jamner.
Mo..8007875519.
G9.plant..3300.
Dispach..20/11/2026`,
      { now: NOW }
    )
    expect(parsed.name).toBe("Ganesh vinod patil")
    expect(parsed.phone).toBe("8007875519")
    expect(parsed.quantity).toBe("3300")
    expect(parsed.plantHint).toBe("banana")
    expect(parsed.subtypeHint).toBe("G-9")
    expect(day(parsed.deliveryDate)).toEqual([2026, 11, 20])

    const place = resolvePlaces(parsed, PLACES)
    expect(place.village.name).toBe("Chincholi")
    expect(place.taluka).toBe("Jamner")
    expect(place.needsVillageChoice).toBe(false)

    expect(matchPlant(parsed, PLANTS).subtypeName).toBe("G-9")
  })

  test("marathi labels sanpule chopda", () => {
    const parsed = parseWhatsAppOrder(
      `केळी G-9 रोप ऑर्डर
नाव-मच्छिद्र आनंदा पाटील
गाव-सनपुले ता चोपडा जि जळगाव
रोप संख्या-3000
(केळी G-9)
मोबाईल नं -9764587017
पोच दिनांक -01/12/202`,
      { now: NOW }
    )
    expect(parsed.name).toBe("मच्छिद्र आनंदा पाटील")
    expect(parsed.phone).toBe("9764587017")
    expect(parsed.quantity).toBe("3000")
    expect(parsed.subtypeHint).toBe("G-9")
    expect(day(parsed.deliveryDate)).toEqual([2026, 12, 1])

    const place = resolvePlaces(parsed, PLACES)
    expect(place.village.name).toBe("Sanpule")
    expect(place.taluka).toBe("Chopda")
    expect(place.district).toBe("Jalgaon")
  })

  test("one marathi sentence without phone", () => {
    const parsed = parseWhatsAppOrder(
      "500 केळी रोप चाळीसगाव वलठाण बबन निवृत्ती मोरे तारीख 22 .11.2026 ला पाठवणे साहेब",
      { now: NOW }
    )
    expect(parsed.phone).toBe("")
    expect(parsed.quantity).toBe("500")
    expect(parsed.plantHint).toBe("banana")
    expect(parsed.subtypeHint).toBe("")
    expect(parsed.name).toBe("बबन निवृत्ती मोरे")
    expect(day(parsed.deliveryDate)).toEqual([2026, 11, 22])

    const place = resolvePlaces(parsed, PLACES)
    expect(place.taluka).toBe("Chalisgaon")
    expect(place.village.name).toBe("Varthan")
    expect(place.needsVillageChoice).toBe(false)

    const plant = matchPlant(parsed, PLANTS)
    expect(plant.plantName).toBe("Banana")
    expect(plant.subtypeId).toBe("")
  })

  test("asks when two villages in the same taluka match", () => {
    const parsed = parseWhatsAppOrder("Ravi Patil\nChincholi, ta - jamner.\nG9-1000", { now: NOW })
    const rows = [
      ...PLACES,
      { type: "village", name: "Chincholi", taluka: "Jamner", district: "Jalgaon", state: "Maharashtra" },
    ]
    const place = resolvePlaces(parsed, rows)
    expect(place.needsVillageChoice).toBe(true)
    expect(place.villageChoices.length).toBeGreaterThan(1)
  })

  test("navin order template with rate, media and advance detail", () => {
    const parsed = parseWhatsAppOrder(
      `नवीन ऑर्डर

नाव- मच्छिद्र आनंदा पाटील
गाव- सनपुले ता चोपडा जि जळगाव
नंबर- 9764587017
रोप/Variety- केळी G-9
रोप संख्या - 3000
मीडिया- 8
भाव - 2.50
डिलिव्हरी डेट- 01/12/2026
ॲडव्हान्स डिटेल- 2000 UPI`,
      { now: NOW }
    )
    expect(parsed.name).toBe("मच्छिद्र आनंदा पाटील")
    expect(parsed.phone).toBe("9764587017")
    expect(parsed.quantity).toBe("3000")
    expect(parsed.rate).toBe("2.50")
    expect(parsed.advance).toBe("2000")
    expect(parsed.advanceMode).toBe("UPI")
    expect(parsed.media).toBe("8")
    expect(parsed.cavityCount).toBe("8")
    expect(parsed.plantHint).toBe("banana")
    expect(parsed.subtypeHint).toBe("G-9")
    expect(day(parsed.deliveryDate)).toEqual([2026, 12, 1])

    const place = resolvePlaces(parsed, PLACES)
    expect(place.village.name).toBe("Sanpule")
    expect(place.taluka).toBe("Chopda")
    expect(place.district).toBe("Jalgaon")

    const plant = matchPlant(parsed, PLANTS)
    expect(plant.plantName).toBe("Banana")
    expect(plant.subtypeName).toBe("G-9")
  })

  test("valthan search query can hit Varthan", () => {
    expect(placeSearchQueries("वलठाण").some((q) => q.includes("varthan"))).toBe(true)
    expect(placeSearchQueries("सोनवद खुर्द").some((q) => q.includes("sonwad"))).toBe(true)
  })
})
