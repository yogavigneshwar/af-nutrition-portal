'use client';

import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet, Calendar, ChevronLeft, ChevronRight,
  Search, Download, Users, Coffee, Activity, Wallet, CheckCircle2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  formatCurrency, formatDate, getLocalDateString,
  parseLocalDate, addDaysToDateString, getPlanDaysStats
} from '../../lib/utils';

function getMondayOfWeek(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return getLocalDateString(d);
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = val === undefined || val === null ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const WeeklyRecordsPanel: React.FC = () => {
  const { customers, shakeLogs, invoices, bmiRecords } = useApp();

  const todayStr = useMemo(() => getLocalDateString(), []);
  const [weekStartStr, setWeekStartStr] = useState<string>(() => getMondayOfWeek(todayStr));
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Build 7 dates of the selected week (Mon - Sun)
  const weekDays = useMemo(() => {
    const days: { dateStr: string; dayShort: string; dateLabel: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const dateStr = addDaysToDateString(weekStartStr, i);
      const d = parseLocalDate(dateStr);
      days.push({
        dateStr,
        dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dateLabel: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      });
    }
    return days;
  }, [weekStartStr]);

  const weekEndStr = weekDays[6]?.dateStr || weekStartStr;

  const handleShiftWeek = (deltaWeeks: number) => {
    setWeekStartStr(prev => addDaysToDateString(prev, deltaWeeks * 7));
  };

  const handlePickDate = (picked: string) => {
    if (!picked) return;
    setWeekStartStr(getMondayOfWeek(picked));
  };

  // Build weekly row data for every customer
  const customerWeeklyRows = useMemo(() => {
    return customers.map(cust => {
      const dayCounts = weekDays.map(wd => {
        return shakeLogs
          .filter(log => log.customerId === cust.id && log.date === wd.dateStr)
          .reduce((sum, log) => sum + (log.shakeCount || 0), 0);
      });

      const weekTotalShakes = dayCounts.reduce((a, b) => a + b, 0);

      // Payments recorded during this week for this customer
      const weekPaid = invoices
        .filter(inv => inv.customerId === cust.id && inv.date >= weekStartStr && inv.date <= weekEndStr)
        .reduce((sum, inv) => sum + (inv.amountPaid !== undefined ? inv.amountPaid : inv.total), 0);

      // Latest BMI record for this customer
      const latestBmi = bmiRecords.find(b => b.customerId === cust.id);
      const heightCm = latestBmi?.heightCm ?? cust.heightCm ?? null;
      const weightKg = latestBmi?.weightKg ?? cust.weightKg ?? null;
      const bmi = latestBmi?.bmi ?? cust.bmi ?? null;

      const daysStats = getPlanDaysStats(cust.startDate, cust.endDate, cust.durationInDays);

      return {
        customer: cust,
        dayCounts,
        weekTotalShakes,
        weekPaid,
        heightCm,
        weightKg,
        bmi,
        daysStats,
      };
    });
  }, [customers, shakeLogs, invoices, bmiRecords, weekDays, weekStartStr, weekEndStr]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return customerWeeklyRows.filter(row => {
      const c = row.customer;
      const matchesSearch =
        !q ||
        c.fullName.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.id.toLowerCase().includes(q);
      const matchesType = typeFilter === 'All' || c.customerType === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [customerWeeklyRows, searchQuery, typeFilter]);

  const totalWeekShakes = useMemo(
    () => filteredRows.reduce((s, r) => s + r.weekTotalShakes, 0),
    [filteredRows]
  );

  const activeThisWeekCount = useMemo(
    () => filteredRows.filter(r => r.weekTotalShakes > 0).length,
    [filteredRows]
  );

  const totalWeekRevenue = useMemo(
    () => filteredRows.reduce((s, r) => s + r.weekPaid, 0),
    [filteredRows]
  );

  const totalOutstandingBalance = useMemo(
    () => filteredRows.reduce((s, r) => s + (r.customer.balanceDue || 0), 0),
    [filteredRows]
  );

  // Export clean Excel-compatible UTF-8 BOM CSV
  const handleExportExcel = () => {
    const headers = [
      'Customer ID',
      'Full Name',
      'Phone',
      'Customer Type',
      'Branch',
      'Program',
      'Plan Start',
      'Plan End',
      'Days Remaining',
      ...weekDays.map(d => `${d.dayShort} (${d.dateLabel})`),
      'Weekly Shakes Total',
      'Total Consumed',
      'Remaining Shakes',
      'Height (cm)',
      'Weight (kg)',
      'BMI',
      'Paid This Week (Rs)',
      'Total Lifetime Paid (Rs)',
      'Balance Due (Rs)',
      'Payment Status',
    ];

    const csvRows = filteredRows.map(r => {
      const c = r.customer;
      return [
        c.id,
        c.fullName,
        c.phone,
        c.customerType,
        c.branch,
        c.currentProgram,
        c.startDate,
        c.endDate,
        r.daysStats.isExpired ? 0 : r.daysStats.daysRemaining,
        ...r.dayCounts,
        r.weekTotalShakes,
        c.consumedShakes,
        c.remainingShakes,
        r.heightCm ?? '',
        r.weightKg ?? '',
        r.bmi ?? '',
        r.weekPaid,
        c.totalSpent,
        c.balanceDue || 0,
        c.paymentStatus,
      ].map(escapeCsvCell).join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...csvRows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `AF-Nutrition-Weekly-Records-${weekStartStr}-to-${weekEndStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setToastMessage(`Exported ${filteredRows.length} customer weekly records to Excel (.CSV)!`);
    setTimeout(() => setToastMessage(null), 4000);
  };

  return (
    <div className="space-y-5">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-950 text-gold-300 border border-gold-400/50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center space-x-2.5 text-xs font-bold animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Week Controls & Excel Export Toolbar */}
      <div className="bg-gradient-to-r from-[#031d15] via-[#052b20] to-[#031d15] rounded-3xl p-5 text-white border border-emerald-800/60 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-gold-500/20 text-gold-400 border border-gold-400/30 inline-flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Weekly Customer Sheet
          </span>
          <h2 className="text-xl font-black text-white mt-1.5">
            Weekly Customer Records ({formatDate(weekStartStr)} – {formatDate(weekEndStr)})
          </h2>
          <p className="text-xs text-emerald-200/80 mt-0.5">
            7-day attendance, daily shakes, BMI weight snapshot, and payment summary ready for Excel export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center space-x-1.5 bg-emerald-950/70 p-1.5 rounded-2xl border border-emerald-800/60">
            <button
              type="button"
              onClick={() => handleShiftWeek(-1)}
              className="p-2 rounded-xl bg-emerald-900/40 hover:bg-emerald-800 text-emerald-200 hover:text-white transition-colors cursor-pointer"
              title="Previous Week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center space-x-1.5 px-2">
              <Calendar className="w-3.5 h-3.5 text-gold-400" />
              <input
                type="date"
                value={weekStartStr}
                onChange={(e) => handlePickDate(e.target.value)}
                className="bg-transparent text-xs font-black text-white outline-none cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={() => handleShiftWeek(1)}
              className="p-2 rounded-xl bg-emerald-900/40 hover:bg-emerald-800 text-emerald-200 hover:text-white transition-colors cursor-pointer"
              title="Next Week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStartStr(getMondayOfWeek(todayStr))}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-emerald-800 hover:bg-emerald-700 text-white cursor-pointer"
            >
              This Week
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-5 py-3 rounded-2xl bg-gradient-to-r from-gold-500 to-amber-500 hover:from-gold-400 hover:to-amber-400 text-slate-950 font-black text-xs shadow-lg shadow-gold-500/20 flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel (.CSV)</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-2">
            <Users className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Customers Listed</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{filteredRows.length} Members</p>
          <p className="text-[10px] text-emerald-700 font-bold mt-0.5">{activeThisWeekCount} visited this week</p>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-gold-100 text-amber-900 flex items-center justify-center mb-2">
            <Coffee className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Weekly Shakes Served</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{totalWeekShakes} Shakes</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Mon – Sun total</p>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center mb-2">
            <Wallet className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Collected This Week</p>
          <p className="text-xl font-black text-emerald-700 mt-0.5">{formatCurrency(totalWeekRevenue)}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">All member payments</p>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center mb-2">
            <Activity className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Balance Due</p>
          <p className="text-xl font-black text-rose-600 mt-0.5">{formatCurrency(totalOutstandingBalance)}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Across listed customers</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer name, phone, or ID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand-500 outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-white outline-none"
        >
          <option value="All">All Customer Types</option>
          <option value="New Customer">New Customer</option>
          <option value="Existing Customer">Existing Customer</option>
          <option value="Associate">Associate</option>
          <option value="JP Member">JP Member</option>
          <option value="Preferred Customer">Preferred Customer</option>
        </select>
      </div>

      {/* Weekly Records Matrix Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-3">Customer</th>
                <th className="py-3.5 px-3">Plan & Days Left</th>
                {weekDays.map(d => (
                  <th key={d.dateStr} className="py-3.5 px-2 text-center whitespace-nowrap">
                    <div>{d.dayShort}</div>
                    <div className="text-[9px] text-slate-400 font-medium">{d.dateLabel}</div>
                  </th>
                ))}
                <th className="py-3.5 px-3 text-center">Week Total</th>
                <th className="py-3.5 px-3 text-center">Shakes Left</th>
                <th className="py-3.5 px-3 text-center">Weight / BMI</th>
                <th className="py-3.5 px-3 text-right">Paid / Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-400">
                    No customer records match your filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map(row => {
                  const c = row.customer;
                  return (
                    <tr key={c.id} className="hover:bg-emerald-50/20 transition-colors">
                      <td className="py-3 px-3">
                        <p className="font-black text-slate-900">{c.fullName}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{c.phone} • {c.customerType}</p>
                      </td>

                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-800 truncate max-w-[130px]">{c.programDuration}</p>
                        <p className={`text-[10px] font-bold ${row.daysStats.isExpired ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {row.daysStats.isExpired ? 'Expired' : `${row.daysStats.daysRemaining} days left`}
                        </p>
                      </td>

                      {row.dayCounts.map((cnt, idx) => (
                        <td key={idx} className="py-3 px-2 text-center">
                          {cnt > 0 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 font-black text-[11px] border border-emerald-300">
                              {cnt}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-medium">—</span>
                          )}
                        </td>
                      ))}

                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-lg bg-gold-100 text-amber-900 font-black">
                          {row.weekTotalShakes}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center font-bold text-slate-800">
                        {c.remainingShakes} / {c.allottedShakes}
                      </td>

                      <td className="py-3 px-3 text-center">
                        {row.bmi ? (
                          <div>
                            <span className="font-black text-slate-900">{row.weightKg} kg</span>
                            <span className="block text-[10px] text-emerald-700 font-bold">BMI: {row.bmi}</span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">Not Checked</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <p className="font-bold text-emerald-700">{formatCurrency(c.totalSpent)}</p>
                        {c.balanceDue > 0 ? (
                          <span className="text-[10px] font-black text-rose-600">Bal: {formatCurrency(c.balanceDue)}</span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400">Paid</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
