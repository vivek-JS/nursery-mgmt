import { mapDispatchToChallanPages, mapDispatchToRamInvoicePages } from "./dispatchDocumentMappers"
import { renderDeliveryChallanBody } from "./deliveryChallanTemplate"
import { renderRamBiotechInvoiceBody } from "./ramBiotechInvoiceTemplate"

const farmer = {
  _id: "f1",
  name: "Yogesh",
  mobileNumber: "9",
  village: "Kerhale",
  talukaName: "Amalner",
}

test("one farmer with two vehicle orders prints as one challan", () => {
  const dispatch = {
    driverName: "Raju",
    vehicleName: "MH19",
    orderIds: [
      {
        _id: "o1",
        orderId: 4901,
        numberOfPlants: 30000,
        rate: 2,
        farmer,
        plantName: { name: "Watermelon" },
        officialDeliveryChallanNumber: "R3610",
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 20000, modeOfPayment: "Cash", paymentDate: "2026-11-21" },
          { paymentStatus: "PENDING", paidAmount: 999, modeOfPayment: "UPI", paymentDate: "2026-11-21" },
        ],
      },
      {
        _id: "o2",
        orderId: 4902,
        numberOfPlants: 2000,
        rate: 5,
        farmer,
        plantName: { name: "Papaya" },
        officialDeliveryChallanNumber: "R3611",
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 10000, modeOfPayment: "UPI", paymentDate: "2026-11-22" },
        ],
      },
      {
        _id: "o4",
        orderId: 4904,
        numberOfPlants: 400,
        rate: 4,
        isBillable: false,
        farmer,
        plantName: { name: "Banana" },
        officialNonBillableDeliveryChallanNumber: "R3613",
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 500, modeOfPayment: "Cash", paymentDate: "2026-11-22" },
        ],
      },
      {
        _id: "o3",
        orderId: 4903,
        numberOfPlants: 100,
        rate: 1,
        farmer: { _id: "f2", name: "Other", mobileNumber: "8", village: "Loni" },
        plantName: { name: "Guava" },
        officialDeliveryChallanNumber: "R3612",
      },
    ],
    orderDispatchDetails: [
      { orderId: "o1", dispatchQuantity: 30000, crates: [{ plantCount: 30238, cavityName: "126" }] },
      { orderId: "o2", dispatchQuantity: 2000, crates: [{ plantCount: 2000, cavityName: "99" }] },
      { orderId: "o4", dispatchQuantity: 400, crates: [] },
      { orderId: "o3", dispatchQuantity: 100, crates: [] },
    ],
  }

  const pages = mapDispatchToChallanPages(dispatch, "23/11/2026")
  expect(pages).toHaveLength(2)
  expect(pages[0].orders.map((order) => order.invoiceLabel)).toEqual(["R3610", "R3610", "R3610"])
  expect(pages[0].invoiceLabel).toBe("R3610")
  expect(pages[0].orders[0].freePlants).toBe(238)
  expect(pages[0].orders[0].paymentEntries).toHaveLength(1)
  expect(pages[0].orders[2].billable).toBe(false)
  expect(pages[0].orders[2].paymentEntries).toHaveLength(1)
  expect(pages[0].orders[2].paymentEntries[0].paidAmount).toBe(500)
  expect(pages[0].totalPaid).toBe(30500)
  expect(pages[0].dispatchTotal).toBe(71600)
  expect(pages[0].remaining).toBe(41100)
  expect(pages[0].farmerName).toBe("Yogesh")
  expect(pages[0].village).toBe("Kerhale")
  expect(pages[0].taluka).toBe("Amalner")
  expect(pages[1].orders).toBeUndefined()
  expect(pages[1].invoiceLabel).toBe("R3612")

  const html = renderDeliveryChallanBody(pages)
  expect(html.match(/class="challan-page"/g)).toHaveLength(2)
  expect(html).toContain("R3610")
  expect(html).not.toContain("R3611")
  expect(html).not.toContain("R3613")
  expect(html).toContain("#4901")
  expect(html).not.toContain("##4901")
  expect(html).toContain("#4902")
  expect(html).toContain("#4904")
  expect(html).toContain("Yogesh")
  expect(html).not.toContain("योगेश")
  expect(html).toContain("तालुका")
  expect(html).toContain("Amalner")
  expect(html).toContain("Kerhale")
  expect(html).not.toContain("Amalner -&gt; Kerhale")
  expect(html).toContain("238")
  expect(html).not.toContain("999")
  expect(html).toContain("₹500")
})

test("non-billable order still prints collected advance on its challan", () => {
  const dispatch = {
    transportId: "1391",
    driverName: "Kiran",
    vehicleName: "MH48",
    orderIds: [
      {
        _id: "o4546",
        orderId: 4546,
        numberOfPlants: 3000,
        rate: 11,
        isBillable: false,
        farmer: { _id: "f4546", name: "Dinesh", mobileNumber: "9823180369", village: "Dambhurni" },
        plantName: {
          name: "Papaya",
          subtypes: [{ _id: "st1", name: "Pandurang", isBillable: false }],
        },
        plantSubtype: "st1",
        officialNonBillableDeliveryChallanNumber: "R3636",
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 7000, modeOfPayment: "UPI", paymentDate: "2026-11-02", paymentTiming: "advance" },
          { paymentStatus: "PENDING", paidAmount: 26000, modeOfPayment: "NEFT/RTGS", paymentDate: "2026-11-23", paymentTiming: "balance" },
        ],
      },
    ],
    orderDispatchDetails: [{ orderId: "o4546", dispatchQuantity: 3000, crates: [] }],
  }

  const pages = mapDispatchToChallanPages(dispatch, "24/11/2026")
  expect(pages).toHaveLength(1)
  expect(pages[0].paymentEntries).toHaveLength(1)
  expect(pages[0].paymentEntries[0].paidAmount).toBe(7000)
  expect(pages[0].totalPaid).toBe(7000)
  expect(pages[0].dispatchTotal).toBe(33000)
  expect(pages[0].remaining).toBe(26000)

  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("UPI")
  expect(html).toContain("₹7,000")
  expect(html).not.toContain("NEFT/RTGS")
  expect(html).not.toContain("कोणतेही पेमेंट नाही")
})

test("unchecked print advance omits payment rows and keeps remaining", () => {
  const dispatch = {
    transportId: "1391",
    driverName: "Kiran",
    vehicleName: "MH48",
    orderIds: [
      {
        _id: "o4546",
        orderId: 4546,
        numberOfPlants: 3000,
        rate: 11,
        farmer: { _id: "f4546", name: "Dinesh", mobileNumber: "9823180369", village: "Dambhurni" },
        plantName: { name: "Banana" },
        officialDeliveryChallanNumber: "R3636",
        printAdvanceOnDc: false,
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 7000, modeOfPayment: "UPI", paymentDate: "2026-11-02" },
        ],
      },
    ],
    orderDispatchDetails: [{ orderId: "o4546", dispatchQuantity: 3000, crates: [] }],
  }

  const pages = mapDispatchToChallanPages(dispatch, "24/11/2026")
  expect(pages).toHaveLength(1)
  expect(pages[0].paymentEntries).toHaveLength(0)
  expect(pages[0].totalPaid).toBe(7000)
  expect(pages[0].remaining).toBe(26000)

  const html = renderDeliveryChallanBody(pages)
  expect(html).not.toContain("पेमेंट तपशील")
  expect(html).not.toContain("₹7,000")
})

test("combined farmer challan omits advance only for the unchecked order", () => {
  const dispatch = {
    driverName: "Ananda Rathod",
    vehicleName: "MH19CY4382",
    orderIds: [
      {
        _id: "o4945",
        orderId: 4945,
        numberOfPlants: 2200,
        rate: 11,
        farmer,
        plantName: { name: "Papaya" },
        officialDeliveryChallanNumber: "R3694",
        printAdvanceOnDc: false,
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 20000, modeOfPayment: "UPI", paymentDate: "2026-11-25" },
        ],
      },
      {
        _id: "o4946",
        orderId: 4946,
        numberOfPlants: 2500,
        rate: 2.8,
        farmer,
        plantName: { name: "Watermelon" },
        officialDeliveryChallanNumber: "R3693",
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 1000, modeOfPayment: "Cash", paymentDate: "2026-11-25" },
        ],
      },
    ],
    orderDispatchDetails: [
      { orderId: "o4945", dispatchQuantity: 2200, crates: [] },
      { orderId: "o4946", dispatchQuantity: 2500, crates: [] },
    ],
  }

  const pages = mapDispatchToChallanPages(dispatch, "27/11/2026")
  const main = pages.find((page) => !page.slip)
  expect(main.totalPaid).toBe(21000)
  expect(main.remaining).toBe(10200)
  const papaya = main.orders.find((order) => String(order.orderRef).includes("4945"))
  const melon = main.orders.find((order) => String(order.orderRef).includes("4946"))
  expect(papaya.paymentEntries).toHaveLength(0)
  expect(melon.paymentEntries).toHaveLength(1)

  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("पेमेंट तपशील")
  expect(html).toContain("₹1,000")
  expect(html).not.toContain("₹20,000")
})

test("mixed plants on one order print as one challan", () => {
  const dispatch = {
    driverName: "Raju",
    vehicleName: "MH19",
    orderIds: [
      {
        _id: "o4916",
        orderId: 4916,
        numberOfPlants: 140,
        farmer: {
          _id: "f9",
          name: "Dilip Martand Patil",
          village: "Sakegaon",
          talukaName: "Bhusawal",
        },
        officialDeliveryChallanNumber: "R3622",
        plantLineItems: [
          {
            plantNameSnapshot: "Watermelon",
            plantSubtypeSnapshot: "Simbha",
            numberOfPlants: 125,
            rate: 2.7,
            isBillable: true,
          },
          {
            plantNameSnapshot: "Papaya",
            plantSubtypeSnapshot: "Pandurang",
            numberOfPlants: 15,
            rate: 11,
            isBillable: false,
          },
        ],
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 100, modeOfPayment: "Cash", paymentDate: "2026-11-23" },
          { paymentStatus: "PENDING", paidAmount: 50, modeOfPayment: "UPI", paymentDate: "2026-11-23" },
        ],
      },
    ],
    orderDispatchDetails: [{ orderId: "o4916", dispatchQuantity: 140, crates: [] }],
  }

  const pages = mapDispatchToChallanPages(dispatch, "23/11/2026")
  expect(pages).toHaveLength(2)
  expect(pages[0].invoiceLabel).toBe("R3622")
  expect(pages[0].dispatchQty).toBe(125)
  expect(pages[0].plantAmount).toBe(337.5)
  expect(pages[0].totalPaid).toBe(100)
  expect(JSON.stringify(pages[0])).not.toMatch(/Pandurang/i)
  expect(pages[0].village).toBe("Sakegaon")
  expect(pages[0].taluka).toBe("Bhusawal")
  expect(pages[0].farmerName).toBe("Dilip Martand Patil")
  expect(pages[1].slip).toBeUndefined()
  expect(pages[1].farmerNotice).toBe("शेतकऱ्याला देणे नाही")
  expect(pages[1].dispatchQty).toBe(15)
  expect(pages[1].plantAmount).toBe(165)
  expect(pages[1].totalPaid).toBe(0)

  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("Watermelon Simbha Plants")
  expect(html).toContain("Papaya Plants")
  expect(html).not.toContain("Papaya Pandurang")
  expect(html).toContain("15 × ₹11 = ₹165")
  expect(html).toContain("125 × ₹2.7 = ₹337.5")
  expect(html).toContain("शेतकऱ्याला देणे नाही")
  expect(html).not.toContain("driver la nahi dene")
  expect(html).not.toContain("Pandurang")
  expect(html).toContain("125 × ₹2.7 = ₹337.5")
  expect(html).toContain("15 × ₹11 = ₹165")
  expect(html).not.toContain(">₹50<")
  expect(html).toContain("₹100")
})

test("instant order challan prints pending and accepted payments and taluka then village", () => {
  const dispatch = {
    isInstantPickup: true,
    driverName: "शेतकरी स्वतः",
    vehicleName: "Farmer pickup",
    orderIds: [
      {
        _id: "oi1",
        orderId: 5001,
        instantDispatch: true,
        numberOfPlants: 100,
        rate: 10,
        farmer: {
          _id: "fi",
          name: "Ramesh",
          mobileNumber: "98",
          village: "Sakegaon",
          talukaName: "Bhusawal",
        },
        plantName: { name: "Banana" },
        officialDeliveryChallanNumber: "R3700",
        payment: [
          { paymentStatus: "PENDING", paidAmount: 400, modeOfPayment: "Cash", paymentDate: "2026-11-25" },
          { paymentStatus: "ACCEPTED", paidAmount: 100, modeOfPayment: "UPI", paymentDate: "2026-11-25" },
          { paymentStatus: "REJECTED", paidAmount: 25, modeOfPayment: "NEFT", paymentDate: "2026-11-25" },
        ],
      },
    ],
    orderDispatchDetails: [{ orderId: "oi1", dispatchQuantity: 100, crates: [] }],
  }

  const pages = mapDispatchToChallanPages(dispatch, "25/11/2026")
  expect(pages).toHaveLength(1)
  expect(pages[0].village).toBe("Sakegaon")
  expect(pages[0].taluka).toBe("Bhusawal")
  expect(pages[0].paymentEntries.map((row) => row.paidAmount)).toEqual([400, 100])
  expect(pages[0].totalPaid).toBe(500)
  expect(pages[0].remaining).toBe(500)

  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("Bhusawal")
  expect(html).toContain("Sakegaon")
  expect(html).not.toContain("Bhusawal -&gt; Sakegaon")
  expect(html).toContain("₹400")
  expect(html).toContain("₹100")
  expect(html).not.toContain("₹25")
})

test("combined challan with no payments prints one empty line, one DC, and each order note", () => {
  const dispatch = {
    driverName: "Raju",
    vehicleName: "MH19",
    orderIds: [
      {
        _id: "n1",
        orderId: 4869,
        numberOfPlants: 1000,
        rate: 2,
        farmer,
        plantName: { name: "Papaya" },
        officialDeliveryChallanNumber: "R3655",
        returnReason: "Call before delivery",
        payment: [],
      },
      {
        _id: "n2",
        orderId: 4947,
        numberOfPlants: 200,
        rate: 1,
        farmer,
        plantName: { name: "Papaya" },
        officialDeliveryChallanNumber: "R3656",
        returnReason: "Leave at gate",
        payment: [],
      },
    ],
    orderDispatchDetails: [
      { orderId: "n1", dispatchQuantity: 1000, crates: [] },
      { orderId: "n2", dispatchQuantity: 200, crates: [] },
    ],
  }

  const pages = mapDispatchToChallanPages(dispatch, "25/11/2026")
  expect(pages).toHaveLength(1)
  expect(pages[0].invoiceLabel).toBe("R3655")
  expect(pages[0].orders.map((order) => order.note)).toEqual([
    "Call before delivery",
    "Leave at gate",
  ])

  const html = renderDeliveryChallanBody(pages)
  expect(html).not.toContain("कोणतेही पेमेंट नाही")
  expect(html).not.toContain("पेमेंट तपशील")
  expect(html).toContain("बाकी रक्कम")
  expect(html).not.toContain("जास्त भरलेली")
  expect(html).not.toContain("R3656")
  expect(html).toContain("max-height:210mm")
  expect(html).toContain("Call before delivery")
  expect(html).toContain("Leave at gate")
  expect(html).toContain("#4869")
  expect(html).toContain("#4947")
  expect(html).toContain("1,000 × ₹2 = ₹2,000")
  expect(html).toContain("200 × ₹1 = ₹200")
})

test("papaya challan prints the order rate when the line rate is 0 and the non-billable variety rate", () => {
  const dispatch = {
    driverName: "Raju",
    vehicleName: "MH19",
    orderIds: [
      {
        _id: "n1",
        orderId: 4869,
        numberOfPlants: 1020,
        rate: 15,
        farmer,
        plantName: { name: "Papaya", subtypes: [{ _id: "v", name: "Vikram 77" }] },
        plantSubtype: "v",
        plantLineItems: [
          {
            plantNameSnapshot: "Papaya",
            plantSubtypeSnapshot: "Vikram 77",
            numberOfPlants: 1020,
            rate: 0,
          },
        ],
        officialDeliveryChallanNumber: "R3655",
        payment: [],
      },
      {
        _id: "n2",
        orderId: 4947,
        numberOfPlants: 200,
        rate: 11,
        farmer,
        plantName: {
          name: "Papaya",
          subtypes: [{ _id: "p", name: "Pandurang", isBillable: false }],
        },
        plantSubtype: "p",
        officialNonBillableDeliveryChallanNumber: "R3656",
        payment: [],
      },
    ],
    orderDispatchDetails: [
      { orderId: "n1", dispatchQuantity: 1020, crates: [] },
      { orderId: "n2", dispatchQuantity: 200, crates: [] },
    ],
  }

  const pages = mapDispatchToChallanPages(dispatch, "26/11/2026")
  expect(pages).toHaveLength(2)
  expect(pages[0].invoiceLabel).toBe("R3655")
  expect(pages[0].dispatchTotal).toBe(15300)
  expect(JSON.stringify(pages[0])).not.toContain("#4947")
  expect(pages[1].slip).toBeUndefined()
  expect(pages[1].invoiceLabel).toBe("R3656")
  expect(pages[1].farmerNotice).toBe("शेतकऱ्याला देणे नाही")
  expect(pages[1].dispatchTotal).toBe(2200)
  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("Papaya Vikram 77 Plants")
  expect(html).toContain("Papaya Plants")
  expect(html).not.toContain("Papaya Pandurang")
  expect(html).toContain("1,020 × ₹15 = ₹15,300")
  expect(html).toContain("200 × ₹11 = ₹2,200")
  expect(html).toContain("R3656")
  expect(html).toContain("शेतकऱ्याला देणे नाही")
  expect(html).not.toContain("driver la nahi dene")
  expect(html).not.toContain("× ₹0")

  const invoice = renderRamBiotechInvoiceBody(mapDispatchToRamInvoicePages(dispatch, "26/11/2026"))
  expect(invoice).toContain(">15<")
  expect(invoice).toContain(">11<")
  expect(invoice).toContain("2,200.00")
  expect(invoice).toContain("15,300.00")
})

test("one farmer challan keeps a single DC and shows advance above the bill", () => {
  const dispatch = {
    driverName: "Ananda Rathod",
    vehicleName: "MH19CY4382",
    orderIds: [
      {
        _id: "o4945",
        orderId: 4945,
        numberOfPlants: 2200,
        rate: 11,
        isBillable: false,
        farmer,
        plantName: { name: "Papaya" },
        officialNonBillableDeliveryChallanNumber: "R3694",
        payment: [
          { paymentStatus: "COLLECTED", paidAmount: 20000, modeOfPayment: "UPI", paymentDate: "2026-11-25" },
        ],
      },
      {
        _id: "o4946",
        orderId: 4946,
        numberOfPlants: 2500,
        rate: 2.8,
        farmer,
        plantName: { name: "Watermelon" },
        officialDeliveryChallanNumber: "R3693",
        payment: [],
      },
    ],
    orderDispatchDetails: [
      { orderId: "o4945", dispatchQuantity: 2200, crates: [] },
      { orderId: "o4946", dispatchQuantity: 2500, crates: [] },
    ],
  }

  const pages = mapDispatchToChallanPages(dispatch, "27/11/2026")
  const main = pages.find((page) => !page.slip)
  expect(main.invoiceLabel).toBe("R3693")
  expect(main.dispatchTotal).toBe(31200)
  expect(main.totalPaid).toBe(20000)
  expect(main.remaining).toBe(11200)
  expect(main.excessPaid).toBe(0)
  expect(main.orders.every((order) => order.invoiceLabel === "R3693")).toBe(true)

  const html = renderDeliveryChallanBody(pages)
  expect(html).toContain("R3693")
  expect(html).not.toContain("R3694")
  expect(html).toContain("2,200 × ₹11 = ₹24,200")
  expect(html).toContain("₹7,000")
  expect(html).toContain("₹20,000")
  expect(html).toContain("₹11,200")
  expect(html).not.toContain("जास्त भरलेली")
})

test("an order with no rate prints quantity and does not throw", () => {
  const dispatch = {
    driverName: "Raju",
    vehicleName: "MH19",
    orderIds: [
      {
        _id: "z1",
        orderId: 6001,
        numberOfPlants: 50,
        farmer,
        plantName: { name: "Papaya" },
        officialDeliveryChallanNumber: "R3800",
        payment: [],
      },
    ],
    orderDispatchDetails: [{ orderId: "z1", dispatchQuantity: 50, crates: [] }],
  }
  const html = renderDeliveryChallanBody(mapDispatchToChallanPages(dispatch, "27/11/2026"))
  expect(html).toContain("50")
  expect(html).not.toContain("× ₹")
  const invoice = renderRamBiotechInvoiceBody(mapDispatchToRamInvoicePages(dispatch, "27/11/2026"))
  expect(invoice).toContain("50")
  expect(invoice).not.toContain("× ₹")
})

test("three varieties on one farmer challan keep the normal type size", () => {
  const orders = [1, 2, 3].map((n) => ({
    _id: `t${n}`,
    orderId: 5000 + n,
    numberOfPlants: 100,
    rate: 2,
    farmer,
    plantName: { name: `Crop ${n}` },
    officialDeliveryChallanNumber: "R3700",
    payment: [],
  }))
  const html = renderDeliveryChallanBody(
    mapDispatchToChallanPages(
      {
        driverName: "Raju",
        vehicleName: "MH19",
        orderIds: orders,
        orderDispatchDetails: orders.map((order) => ({
          orderId: order._id,
          dispatchQuantity: 100,
          crates: [],
        })),
      },
      "26/11/2026"
    )
  )
  expect(html).not.toContain("max-height:210mm")
  expect(html).toContain("font-size:7.5pt")
})

test("two orders on one farmer print one DC, variety lines, and no payment box", () => {
  const watermelon = {
    name: "Watermelon",
    subtypes: [
      { _id: "vishwa", name: "Vishwa" },
      { _id: "navkiran", name: "Navkiran" },
    ],
  }
  const line = (qty) => ({
    plantNameSnapshot: "Watermelon",
    numberOfPlants: qty,
    rate: 2.5,
  })
  const orders = [
    {
      _id: "s1",
      orderId: 3158,
      numberOfPlants: 6000,
      rate: 2.5,
      farmer,
      plantName: watermelon,
      plantSubtype: "vishwa",
      plantLineItems: [line(6000)],
      officialDeliveryChallanNumber: "R3706 · R3705",
      payment: [{ paymentStatus: "COLLECTED", paidAmount: 0, modeOfPayment: "Cash" }],
    },
    {
      _id: "s2",
      orderId: 3159,
      numberOfPlants: 12000,
      rate: 2.5,
      farmer,
      plantName: watermelon,
      plantSubtype: "navkiran",
      plantLineItems: [line(12000)],
      officialDeliveryChallanNumber: "R3705",
      payment: [],
    },
  ]
  const html = renderDeliveryChallanBody(
    mapDispatchToChallanPages(
      {
        driverName: "shubham salve",
        vehicleName: "MH04HS1229",
        orderIds: orders,
        orderDispatchDetails: orders.map((order) => ({
          orderId: order._id,
          dispatchQuantity: order.numberOfPlants,
          crates: [],
        })),
      },
      "27/11/2026"
    )
  )
  expect(html).toContain("R3705")
  expect(html).not.toContain("R3706")
  expect(html).toContain("Order #3158, Order #3159")
  expect(html).toContain("#3158 Watermelon Vishwa")
  expect(html).toContain("#3159 Watermelon Navkiran")
  expect(html).toContain("6,000 × ₹2.5 = ₹15,000")
  expect(html).toContain("12,000 × ₹2.5 = ₹30,000")
  expect(html).toContain("₹45,000")
  expect(html).not.toContain("पेमेंट तपशील")
  expect(html).not.toContain("कोणतेही पेमेंट नाही")
})

test("a non-papaya variety named Pandurang stays on the regular challan", () => {
  const html = renderDeliveryChallanBody(
    mapDispatchToChallanPages(
      {
        driverName: "Raju",
        vehicleName: "MH19",
        orderIds: [
          {
            _id: "w1",
            orderId: 7001,
            numberOfPlants: 100,
            rate: 3,
            farmer,
            plantName: { name: "Watermelon", subtypes: [{ _id: "pan", name: "Pandurang" }] },
            plantSubtype: "pan",
            officialDeliveryChallanNumber: "R3801",
            payment: [],
          },
        ],
        orderDispatchDetails: [{ orderId: "w1", dispatchQuantity: 100, crates: [] }],
      },
      "27/11/2026"
    )
  )
  expect(html.match(/class="challan-page/g)).toHaveLength(1)
  expect(html).toContain("Watermelon Pandurang")
  expect(html).not.toContain("शेतकऱ्याला देणे नाही")
})
