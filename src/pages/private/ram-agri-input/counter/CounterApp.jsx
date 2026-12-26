import React from "react";
import { Route, Routes } from "react-router-dom";
import CounterLayout from "./CounterLayout";
import CounterHome from "./CounterHome";
import CounterMerchantsList from "./CounterMerchantsList";
import CounterMerchantNew from "./CounterMerchantNew";
import CounterMerchantDetail from "./CounterMerchantDetail";
import CounterItemsList from "./CounterItemsList";
import CounterOpeningStock from "./CounterOpeningStock";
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
        <Route path="opening-stock" element={<CounterOpeningStock />} />
        <Route path="payments" element={<CounterPhasePlaceholder title="Payments & Accounting" phase="5" />} />
        <Route path="stock" element={<CounterPhasePlaceholder title="Stock & Products" phase="2" />} />
        <Route path="sell-orders" element={<CounterPhasePlaceholder title="Sell orders" phase="4" />} />
        <Route path="purchase-orders" element={<CounterPhasePlaceholder title="Purchase orders" phase="3" />} />
      </Route>
    </Routes>
  );
}