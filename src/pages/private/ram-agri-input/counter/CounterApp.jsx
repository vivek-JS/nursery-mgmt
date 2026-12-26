import React from "react";
import { Route, Routes } from "react-router-dom";
import CounterLayout from "./CounterLayout";
import CounterHome from "./CounterHome";
import CounterMerchantsList from "./CounterMerchantsList";
import CounterMerchantNew from "./CounterMerchantNew";
import CounterItemsList from "./CounterItemsList";

export default function CounterApp() {
  return (
    <Routes>
      <Route element={<CounterLayout />}>
        <Route index element={<CounterHome />} />
        <Route path="merchants" element={<CounterMerchantsList />} />
        <Route path="merchants/new" element={<CounterMerchantNew />} />
        <Route path="items" element={<CounterItemsList />} />
      </Route>
    </Routes>
  );
}