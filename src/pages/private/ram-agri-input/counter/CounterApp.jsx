import React from "react";
import { Route, Routes } from "react-router-dom";
import CounterLayout from "./CounterLayout";
import CounterHome from "./CounterHome";
import CounterMerchantsList from "./CounterMerchantsList";
import CounterMerchantNew from "./CounterMerchantNew";
import CounterMerchantDetail from "./CounterMerchantDetail";
import CounterItemsList from "./CounterItemsList";
import CounterItemNew from "./CounterItemNew";
import CounterOpeningStock from "./CounterOpeningStock";
import CounterPurchaseOrdersList from "./CounterPurchaseOrdersList";
import CounterPurchaseOrderNew from "./CounterPurchaseOrderNew";
import CounterPurchaseOrderDetail from "./CounterPurchaseOrderDetail";
import CounterStock from "./CounterStock";
import CounterPhasePlaceholder from "./CounterPhasePlaceholder";

export default function CounterApp() {
  return (
    <Routes>
      <Route element={<CounterLayout />}>
        <Route index element={<CounterHome />} />
        <Route path="merchants" element={<CounterMerchantsList />} />
        <Route path="merchants/new" element={<CounterMerchantNew />} />
        <Route path="merchants/:id" element={<CounterMerchantDetail />} />
        <Route path="items" element={<CounterItemsList />} />
        <Route path="items/new" element={<CounterItemNew />} />
        <Route path="opening-stock" element={<CounterOpeningStock />} />
        <Route path="payments" element={<CounterPhasePlaceholder title="Payments & Accounting" phase="5" />} />
        <Route path="stock" element={<CounterStock />} />
        <Route path="sell-orders" element={<CounterPhasePlaceholder title="Sell orders" phase="4" />} />
        <Route path="purchase-orders" element={<CounterPurchaseOrdersList />} />
        <Route path="purchase-orders/new" element={<CounterPurchaseOrderNew />} />
        <Route path="purchase-orders/:id" element={<CounterPurchaseOrderDetail />} />
      </Route>
    </Routes>
  );
}