import { getMaxDispatchQty } from "./dispatchManagerExtra";

test("edit mode still allows saved quantity plus extra when remaining is already negative", () => {
  expect(
    getMaxDispatchQty(-110, 1000, { isEditMode: true, savedDispatchQty: 100 })
  ).toBe(1100);
});

test("edit mode keeps a positive remaining ceiling", () => {
  expect(
    getMaxDispatchQty(200, 1000, { isEditMode: true, savedDispatchQty: 100 })
  ).toBe(1300);
});
