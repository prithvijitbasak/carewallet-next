import React, { Suspense } from "react";
import ReportsContent from "@/components/reports/ReportsContent";
import DataTableShimmer from "@/components/shimmerUIs/DataTableShimmer";
import { ssrFetch } from "@/lib/authFetch";
import { ReportsData } from "@/services/reports.service";

export const dynamic = "force-dynamic";

interface ReportsPageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: string;
  }>;
}

export default async function ReportsPage({
  params,
  searchParams,
}: ReportsPageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;

  const routeUsername = resolvedParams?.username || "";
  const search = resolvedSearchParams?.search || "";
  const startDate = resolvedSearchParams?.startDate || "";
  const endDate = resolvedSearchParams?.endDate || "";
  const page = resolvedSearchParams?.page || "1";

  const queryParams = new URLSearchParams();
  if (search) queryParams.set("search", search);
  if (startDate) queryParams.set("startDate", startDate);
  if (endDate) queryParams.set("endDate", endDate);
  queryParams.set("page", page);
  queryParams.set("limit", "10");

  const endpoint = `/api/ssr/reports?${queryParams.toString()}`;
  const data = await ssrFetch<ReportsData>(endpoint, {
    requireAuth: true,
  });

  const componentKey = `${search}-${startDate}-${endDate}-${page}`;

  return (
    <Suspense fallback={<DataTableShimmer />}>
      <ReportsContent
        key={componentKey}
        initialData={data}
        initialSearch={search}
        initialStartDate={startDate}
        initialEndDate={endDate}
        routeUsername={routeUsername}
      />
    </Suspense>
  );
}
