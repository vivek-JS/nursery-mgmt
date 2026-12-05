import { ownSowDelayText } from "./OwnSowingDateChoice"

test("a delivery before ready is delayed, a later delivery is early", () => {
  expect(ownSowDelayText(-6)).toEqual({ en: "6 days delayed", mr: "6 दिवस उशिरा" })
  expect(ownSowDelayText(4)).toEqual({ en: "ready 4 days before this date", mr: "या तारखेच्या 4 दिवस आधी तयार" })
  expect(ownSowDelayText(0).mr).toBe("या तारखेला तयार")
})
