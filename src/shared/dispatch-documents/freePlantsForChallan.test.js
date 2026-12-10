import { mapOrderToChallanPage, mapOrderToChallanPages } from "./dispatchDocumentMappers"
import { renderDeliveryChallanBody } from "./deliveryChallanTemplate"

test("watermelon free plants are on the order summary and are not billed", () => {
  const order = {
    _id: "o1",
    orderId: 42,
    rate: 10,
    plantName: { name: "Watermelon", freePlantsPerCrate: 1 },
    farmer: { name: "A", mobileNumber: "1", village: "V" },
    cavity: { cavity: 126, numberPerCrate: 1 },
  }
  const dispatch = {
    driverName: "R",
    vehicleName: "MH",
    orderDispatchDetails: [
      {
        orderId: "o1",
        dispatchQuantity: 1500,
        crates: [
          {
            cavityName: "126",
            cavitySize: 126,
            numberPerCrate: 1,
            crateCount: 12,
            plantCount: 1511,
            orderPlantCount: 1500,
            freePlantBonus: 11,
            crateDetails: [],
          },
        ],
      },
    ],
  }
  const page = mapOrderToChallanPage(order, dispatch, "28/10/2026")
  expect(page.freePlants).toBe(11)
  expect(page.dispatchQty).toBe(1500)
  expect(page.plantAmount).toBe(15000)
  const html = renderDeliveryChallanBody([page])
  expect(html).toContain("मोफत रोपे")
  expect(html).toContain("एकूण रोपे")
  expect(html).toContain("1,511")
  expect(html).not.toContain("15,110")
})

test("uses the packed count saved at calculation when bonus was not stored separately", () => {
  const order = {
    _id: "o3",
    orderId: 4513,
    rate: 2,
    plantName: { name: "Watermelon" },
    farmer: { name: "Y" },
  }
  const dispatch = {
    orderDispatchDetails: [
      {
        orderId: "o3",
        dispatchQuantity: 30000,
        crates: [{ plantCount: 30238, crateCount: 240 }],
      },
    ],
  }
  const page = mapOrderToChallanPage(order, dispatch, "22/11/2026")
  expect(page.freePlants).toBe(238)
  expect(page.dispatchQty).toBe(30000)
  expect(renderDeliveryChallanBody([page])).toContain("238")
})

test("partial dispatch prints the dispatched qty, not the booking", () => {
  const order = {
    _id: "o4694",
    orderId: 4694,
    rate: 10,
    numberOfPlants: 2000,
    plantName: { name: "Banana" },
    farmer: { name: "Devidas", mobileNumber: "1", village: "Amode" },
  }
  const dispatch = {
    driverName: "Mohit Dhake",
    vehicleName: "MH19CY9825",
    orderDispatchDetails: [
      {
        orderId: "o4694",
        dispatchQuantity: 1800,
        crates: [{ cavityName: "8 Cavity", crateCount: 75, plantCount: 1800 }],
      },
    ],
  }
  const pages = mapOrderToChallanPages(order, dispatch, "10/12/2026")
  expect(pages).toHaveLength(1)
  expect(pages[0].dispatchQty).toBe(1800)
  expect(pages[0].plantAmount).toBe(18000)
  expect(pages[0].orderCrates[0].plantCount).toBe(1800)
  expect(pages[0].orderCrates[0].crateCount).toBe(75)
  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("1,800")
  expect(html).toContain("8 Cavity")
  expect(html).not.toContain("2,000")
  expect(html).not.toContain("20,000")
})

test("papaya has no free-plant line", () => {
  const order = {
    _id: "o2",
    orderId: 7,
    rate: 5,
    plantName: { name: "Papaya", freePlantsPerCrate: 0 },
    farmer: { name: "B" },
  }
  const dispatch = {
    orderDispatchDetails: [{ orderId: "o2", dispatchQuantity: 800, crates: [] }],
  }
  const page = mapOrderToChallanPage(order, dispatch, "28/10/2026")
  expect(page.freePlants).toBe(0)
  expect(renderDeliveryChallanBody([page])).not.toContain("मोफत रोपे")
})
