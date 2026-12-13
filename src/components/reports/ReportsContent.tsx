"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import { Search, RotateCcw } from "lucide-react";
import { toast } from "react-toastify";
import { DataTable } from "@/components/DataTable";
import DataTableShimmer from "@/components/shimmerUIs/DataTableShimmer";
import {
  alphaNumDate,
  formatDtConven,
  formatInputDate,
} from "@/utils/formatterFunctions";
import ReportDocument from "@/components/reports/ReportDocument";
import { ReportsData } from "@/services/reports.service";
import { ExpenseRecord } from "@/services/day-details.service";
import { useAuth } from "@/hooks/useAuth";

interface ReportsContentProps {
  initialData?: ReportsData | null;
  initialSearch?: string;
  initialStartDate?: string;
  initialEndDate?: string;
  routeUsername?: string;
}

function convertToInputDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return "";
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

export default function ReportsContent({
  initialData,
  initialSearch = "",
  initialStartDate = "",
  initialEndDate = "",
  routeUsername = "",
}: ReportsContentProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [isPending, startTransition] = useTransition();
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const activeUsername =
    user?.username || routeUsername || initialData?.user?.username || "";

  const year = initialData?.year ?? new Date().getFullYear();
  const startDate =
    initialData?.startDate ?? formatDtConven(new Date(year, 0, 1));
  const endDate = initialData?.endDate ?? formatDtConven(new Date());
  const page = initialData?.pagination?.currentPage ?? 1;
  const expenses = initialData?.expenses ?? [];
  const totalPages = initialData?.pagination?.totalPages ?? 1;
  const totalRecords = initialData?.pagination?.totalRecords ?? expenses.length;
  const totalAmount = initialData?.totalAmount ?? "0.00";

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [fromDateInput, setFromDateInput] = useState(
    convertToInputDate(initialStartDate)
  );
  const [toDateInput, setToDateInput] = useState(
    convertToInputDate(initialEndDate)
  );

  const isCustomDateRange = Boolean(initialStartDate || initialEndDate);
  const isFiltered = Boolean(initialSearch || isCustomDateRange);
  const hasAnyInput =
    searchInput !== "" || fromDateInput !== "" || toDateInput !== "";

  const navigateToReport = (url: string) => {
    startTransition(() => {
      router.push(url);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUsername) return;

    const trimmedSearch = searchInput.trim();

    if (!trimmedSearch && !fromDateInput && !toDateInput) {
      navigateToReport(`/${activeUsername}/reports`);
      return;
    }

    if (fromDateInput && toDateInput && fromDateInput > toDateInput) {
      toast.error("From date cannot be after To date");
      return;
    }

    if (fromDateInput && !toDateInput) {
      const todayIso = convertToInputDate(endDate);
      if (todayIso && fromDateInput > todayIso) {
        toast.error("From date cannot be after today unless To date is set");
        return;
      }
    }

    const params = new URLSearchParams();
    if (trimmedSearch) {
      params.set("search", trimmedSearch);
    }

    if (fromDateInput && toDateInput) {
      params.set("startDate", formatInputDate(fromDateInput));
      params.set("endDate", formatInputDate(toDateInput));
    } else if (fromDateInput) {
      params.set("startDate", formatInputDate(fromDateInput));
    } else if (toDateInput) {
      const toParts = toDateInput.split("-");
      params.set("startDate", `01-01-${toParts[0]}`);
      params.set("endDate", formatInputDate(toDateInput));
    }

    const queryString = params.toString();
    const targetUrl = queryString
      ? `/${activeUsername}/reports?${queryString}`
      : `/${activeUsername}/reports`;

    navigateToReport(targetUrl);
  };

  const handleClearFilters = () => {
    if (!activeUsername) return;
    setSearchInput("");
    setFromDateInput("");
    setToDateInput("");
    navigateToReport(`/${activeUsername}/reports`);
  };

  const handlePageChange = (newPage: number) => {
    if (!activeUsername) return;

    const params = new URLSearchParams();
    if (initialSearch) params.set("search", initialSearch);
    if (initialStartDate) params.set("startDate", initialStartDate);
    if (initialEndDate) params.set("endDate", initialEndDate);
    if (newPage > 1) params.set("page", String(newPage));

    const queryString = params.toString();
    const targetUrl = queryString
      ? `/${activeUsername}/reports?${queryString}`
      : `/${activeUsername}/reports`;

    navigateToReport(targetUrl);
  };

  const handleOpenPdf = async () => {
    setIsGeneratingPdf(true);
    const pdfTab = window.open("", "_blank");
    if (pdfTab) {
      pdfTab.document.write(
        "<p style='font-family:sans-serif;padding:24px;'>Generating PDF report, please wait...</p>"
      );
    }

    try {
      const params = new URLSearchParams({
        startDateParam: startDate,
        endDateParam: endDate,
        all: "true",
      });
      if (initialSearch) {
        params.set("search", initialSearch);
      }

      const response = await fetch(
        `/api/expenses/reports/date-range?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch expenses for PDF");
      }

      const result = await response.json();
      const allExpenses: ExpenseRecord[] = result.expenses || [];

      const { pdf } = await import("@react-pdf/renderer");
      const blob = await pdf(
        <ReportDocument
          expenses={allExpenses}
          startDate={startDate}
          endDate={endDate}
          searchQuery={initialSearch || undefined}
        />
      ).toBlob();

      const pdfUrl = URL.createObjectURL(blob);
      if (pdfTab) {
        pdfTab.location.href = pdfUrl;
      } else {
        window.open(pdfUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      if (pdfTab) {
        pdfTab.close();
      }
      toast.error("Failed to generate PDF report");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const columns: ColumnDef<ExpenseRecord>[] = [
    {
      accessorKey: "S.No",
      header: () => <div className="text-center">S.No</div>,
      cell: ({ row }) => <div className="text-center">{row.index + 1}</div>,
    },
    {
      accessorKey: "title",
      header: () => <div className="text-center">Title</div>,
      cell: ({ row }) => (
        <div className="text-center font-medium">{row.getValue("title")}</div>
      ),
    },
    {
      accessorKey: "amount",
      header: () => <div className="text-center">Amount (₹)</div>,
      cell: ({ row }) => {
        const amount = parseFloat(row.getValue("amount"));
        return (
          <div className="font-semibold text-red-600 text-center">
            ₹{amount.toFixed(2)}
          </div>
        );
      },
    },
    {
      accessorKey: "category",
      header: () => <div className="text-center">Category</div>,
      cell: ({ row }) => (
        <div className="text-center">{row.getValue("category")}</div>
      ),
    },
    {
      accessorKey: "date",
      header: () => <div className="text-center">Date</div>,
      cell: ({ row }) => {
        const dateValue = row.getValue("date") as string;
        const formatted = alphaNumDate(dateValue);
        return <div className="text-center">{formatted}</div>;
      },
    },
    {
      accessorKey: "notes",
      header: () => <div className="text-center">Notes</div>,
      cell: ({ row }) => {
        const notes = (row.getValue("notes") as string) || "";
        return (
          <div className="text-center text-gray-600 text-xs">
            {notes.length > 40 ? notes.substring(0, 40) + "..." : notes || "-"}
          </div>
        );
      },
    },
    {
      accessorKey: "createdAt",
      header: () => <div className="text-center">Expense Added On</div>,
      cell: ({ row }) => {
        const createdAtValue = row.getValue("createdAt") as string;
        const formattedCreatedAt = new Date(createdAtValue).toLocaleString(
          "en-GB",
          {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }
        );
        return (
          <div className="text-center text-xs text-gray-500">
            {formattedCreatedAt}
          </div>
        );
      },
    },
  ];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">
            {isCustomDateRange ? "Custom Expense Report" : `${year} Expense Report`}
          </h2>
          <p className="font-medium text-gray-500 text-sm mt-1">
            {startDate} to {endDate} • Total Records:{" "}
            <span className="text-red-500 font-bold">{totalRecords}</span>
            {initialSearch && (
              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#4caf50]/10 text-[#4caf50]">
                Search: &ldquo;{initialSearch}&rdquo;
              </span>
            )}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-500 font-medium">Total Amount Spent</p>
          <h3 className="text-2xl font-extrabold text-red-600">₹{totalAmount}</h3>
        </div>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="mb-6 bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-gray-100"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-end gap-3.5">
          <div className="sm:col-span-2 lg:flex-1 lg:min-w-[220px]">
            <label
              htmlFor="report-search"
              className="block text-xs font-semibold text-gray-600 mb-1.5"
            >
              Search Expenses
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="report-search"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by title, category, or notes..."
                className="w-full pl-10 pr-3.5 py-2.5 bg-white text-gray-800 text-sm rounded-xl border border-gray-200 focus:border-[#4caf50] focus:ring-2 focus:ring-[#4caf50]/20 outline-none transition-all shadow-sm"
              />
            </div>
          </div>

          <div className="lg:w-44">
            <label
              htmlFor="report-from-date"
              className="block text-xs font-semibold text-gray-600 mb-1.5"
            >
              From Date
            </label>
            <input
              id="report-from-date"
              type="date"
              value={fromDateInput}
              onChange={(e) => setFromDateInput(e.target.value)}
              className="w-full px-3 py-2.5 bg-white text-gray-800 text-sm rounded-xl border border-gray-200 focus:border-[#4caf50] focus:ring-2 focus:ring-[#4caf50]/20 outline-none transition-all shadow-sm"
            />
          </div>

          <div className="lg:w-44">
            <label
              htmlFor="report-to-date"
              className="block text-xs font-semibold text-gray-600 mb-1.5"
            >
              To Date
            </label>
            <input
              id="report-to-date"
              type="date"
              value={toDateInput}
              onChange={(e) => setToDateInput(e.target.value)}
              className="w-full px-3 py-2.5 bg-white text-gray-800 text-sm rounded-xl border border-gray-200 focus:border-[#4caf50] focus:ring-2 focus:ring-[#4caf50]/20 outline-none transition-all shadow-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:w-auto flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={isPending}
              className="flex-1 lg:flex-initial inline-flex items-center justify-center gap-2 bg-[#4caf50] hover:bg-[#43a047] disabled:opacity-60 active:scale-[0.99] text-white font-semibold py-2.5 px-5 rounded-xl cursor-pointer transition-all shadow-sm text-sm"
            >
              <Search className="w-4 h-4" />
              <span>{isPending ? "Searching..." : "Search"}</span>
            </button>
            {(hasAnyInput || isFiltered) && (
              <button
                type="button"
                onClick={handleClearFilters}
                disabled={isPending}
                className="inline-flex items-center justify-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2.5 px-4 rounded-xl cursor-pointer transition-colors text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>
      </form>

      <div className="flex justify-end mb-4">
        {expenses.length > 0 && (
          <button
            type="button"
            onClick={handleOpenPdf}
            disabled={isGeneratingPdf}
            className="cursor-pointer bg-[#4caf50] hover:bg-[#43a047] disabled:opacity-60 text-white py-2.5 px-6 rounded-xl font-medium shadow-sm transition-colors text-sm"
          >
            {isGeneratingPdf ? "Generating PDF..." : "Download PDF"}
          </button>
        )}
      </div>

      <div className="pt-2">
        {isPending ? (
          <DataTableShimmer />
        ) : (
          <DataTable
            columns={columns}
            data={expenses}
            pageCount={totalPages}
            pageIndex={page}
            onPageChange={handlePageChange}
          />
        )}
      </div>
    </div>
  );
}
