'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Activity, Scale, Ruler, Calculator, CheckCircle2,
  Printer, Search, ArrowRight, HeartPulse, Target, Flame,
  Calendar, TrendingDown, TrendingUp, ClipboardList, Edit3, Trash2, X,
  ChevronLeft, ChevronRight
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { calculateBmi, formatDate, getLocalDateString } from '../../lib/utils';
import { BmiRecord, Invoice, Customer } from '../../types';
import { InvoiceModal } from '../../components/common/InvoiceModal';
import { SearchableCustomerSelect } from '../../components/common/SearchableCustomerSelect';

function getSuggestedBmr(weightKg: number, heightCm: number, age: number, gender: string): number | null {
  if (!weightKg || !heightCm || !age) return null;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(gender === 'Male' ? base + 5 : base - 161);
}

function computeTargetMetrics(rec: BmiRecord) {
  const effectiveTargetWeight = rec.targetWeightKg;
  const hasWeightGoal =
    effectiveTargetWeight !== undefined &&
    effectiveTargetWeight > 0 &&
    Math.abs(rec.weightKg - effectiveTargetWeight) >= 0.05;

  const weightDelta = hasWeightGoal
    ? Math.round((effectiveTargetWeight! - rec.weightKg) * 10) / 10
    : 0;

  const effectiveTargetFat = rec.targetFatPercent;
  const hasFatGoal =
    rec.bodyFatPercent !== undefined &&
    effectiveTargetFat !== undefined &&
    effectiveTargetFat > 0 &&
    Math.abs(rec.bodyFatPercent - effectiveTargetFat) >= 0.05;

  const fatDelta = hasFatGoal
    ? Math.round((effectiveTargetFat! - rec.bodyFatPercent!) * 10) / 10
    : 0;

  return {
    effectiveTargetWeight,
    hasWeightGoal,
    weightDelta,
    effectiveTargetFat,
    hasFatGoal,
    fatDelta,
    bothSameOrNone: !hasWeightGoal && !hasFatGoal,
  };
}

function formatDelta(current?: number, baseline?: number, unit = '') {
  if (current === undefined || baseline === undefined) return null;
  const diff = Math.round((current - baseline) * 10) / 10;
  if (Math.abs(diff) < 0.05) return null;
  return {
    diff,
    text: `${diff > 0 ? '+' : ''}${diff}${unit}`,
    improved: diff < 0,
  };
}

function BodyAssessmentContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const paramCustomerId = searchParams.get('customer') || '';
  const paramBillId = searchParams.get('bill') || '';

  const { customers, invoices, bmiRecords, addBmiRecord, updateBmiRecord, deleteBmiRecord } = useApp();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(paramCustomerId);
  const [checkDate, setCheckDate] = useState<string>(getLocalDateString());
  const [isSaving, setIsSaving] = useState(false);

  // Edit Assessment Modal State
  const [editingRecord, setEditingRecord] = useState<BmiRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editHeightCm, setEditHeightCm] = useState('');
  const [editWeightKg, setEditWeightKg] = useState('');
  const [editBodyAge, setEditBodyAge] = useState('');
  const [editFat, setEditFat] = useState('');
  const [editVFat, setEditVFat] = useState('');
  const [editBmr, setEditBmr] = useState('');
  const [editBmiOverride, setEditBmiOverride] = useState('');
  const [editChest, setEditChest] = useState('');
  const [editWaist, setEditWaist] = useState('');
  const [editHip, setEditHip] = useState('');
  const [editTargetWeight, setEditTargetWeight] = useState('');
  const [editTargetFat, setEditTargetFat] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Body Composition & Metabolic Details
  const [heightMode, setHeightMode] = useState<'cm' | 'ft'>('cm');
  const [heightCmInput, setHeightCmInput] = useState<string>('');
  const [heightFeet, setHeightFeet] = useState<string>('');
  const [heightInches, setHeightInches] = useState<string>('');
  const [weightKgInput, setWeightKgInput] = useState<string>('');
  const [bodyAgeInput, setBodyAgeInput] = useState<string>('');
  const [bodyFatInput, setBodyFatInput] = useState<string>('');
  const [visceralFatInput, setVisceralFatInput] = useState<string>('');
  const [bmrInput, setBmrInput] = useState<string>('');
  const [bmiManualInput, setBmiManualInput] = useState<string>('');

  // Circumference Measurements (cm)
  const [chestCmInput, setChestCmInput] = useState<string>('');
  const [waistCmInput, setWaistCmInput] = useState<string>('');
  const [hipCmInput, setHipCmInput] = useState<string>('');

  // Target Weight & Target Fat
  const [targetWeightInput, setTargetWeightInput] = useState<string>('');
  const [targetFatInput, setTargetFatInput] = useState<string>('');
  const [healthConditionNotes, setHealthConditionNotes] = useState<string>('');

  const [historySearch, setHistorySearch] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const [weeklyCustomerFilter, setWeeklyCustomerFilter] = useState<string>('All');
  const [recordViewMode, setRecordViewMode] = useState<'weekly' | 'all'>('weekly');
  const [targetPage, setTargetPage] = useState(1);
  const [weeklyPage, setWeeklyPage] = useState(1);
  const [allPage, setAllPage] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    setTargetPage(1);
  }, [targetSearch, historySearch, weeklyCustomerFilter]);

  useEffect(() => {
    setWeeklyPage(1);
    setAllPage(1);
  }, [historySearch, weeklyCustomerFilter, recordViewMode]);

  // Registration Enrollment Bill Modal
  const [billInvoice, setBillInvoice] = useState<Invoice | null>(null);
  const [showBillModal, setShowBillModal] = useState(false);

  useEffect(() => {
    if (paramCustomerId) {
      setSelectedCustomerId(paramCustomerId);
    }
  }, [paramCustomerId]);

  useEffect(() => {
    if (paramBillId && invoices.length > 0) {
      const found = invoices.find(inv => inv.id === paramBillId || inv.invoiceNumber === paramBillId);
      if (found) {
        setBillInvoice(found);
        setShowBillModal(true);
      }
    } else if (paramCustomerId && !paramBillId && searchParams.get('showBill') === '1' && invoices.length > 0) {
      const latestForCust = invoices.find(inv => inv.customerId === paramCustomerId);
      if (latestForCust) {
        setBillInvoice(latestForCust);
        setShowBillModal(true);
      }
    }
  }, [paramBillId, paramCustomerId, invoices, searchParams]);

  const selectedCustomer = useMemo(
    () => customers.find(c => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  // Previous records for selected customer (oldest -> newest)
  const selectedCustomerHistory = useMemo(() => {
    if (!selectedCustomerId) return [];
    return [...bmiRecords]
      .filter(r => r.customerId === selectedCustomerId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [bmiRecords, selectedCustomerId]);

  const firstBaseline = selectedCustomerHistory[0] || null;
  const latestPrevious = selectedCustomerHistory[selectedCustomerHistory.length - 1] || null;

  const selectedCustomerLatestBill = useMemo(() => {
    if (!selectedCustomer) return null;
    return invoices.find(inv => inv.customerId === selectedCustomer.id) || null;
  }, [selectedCustomer, invoices]);

  // Pre-fill persistent height, health condition & targets when selecting customer
  useEffect(() => {
    if (!selectedCustomer) return;
    if (selectedCustomer.heightCm) {
      setHeightCmInput(String(selectedCustomer.heightCm));
    }
    if (firstBaseline?.notes && !healthConditionNotes) {
      setHealthConditionNotes(firstBaseline.notes);
    }
    if (latestPrevious?.targetWeightKg && !targetWeightInput) {
      setTargetWeightInput(String(latestPrevious.targetWeightKg));
    }
    if (latestPrevious?.targetFatPercent && !targetFatInput) {
      setTargetFatInput(String(latestPrevious.targetFatPercent));
    }
  }, [selectedCustomerId]);

  const effectiveHeightCm = useMemo(() => {
    if (heightMode === 'cm') {
      return parseFloat(heightCmInput) || 0;
    }
    const ft = parseFloat(heightFeet) || 0;
    const inch = parseFloat(heightInches) || 0;
    if (ft <= 0 && inch <= 0) return 0;
    return Math.round(((ft * 12) + inch) * 2.54 * 10) / 10;
  }, [heightMode, heightCmInput, heightFeet, heightInches]);

  const effectiveWeightKg = parseFloat(weightKgInput) || 0;
  const custAge = selectedCustomer?.age || 30;
  const custGender = selectedCustomer?.gender || 'Female';

  const liveBmiCalc = useMemo(
    () => calculateBmi(effectiveHeightCm, effectiveWeightKg),
    [effectiveHeightCm, effectiveWeightKg]
  );

  const effectiveBmi = useMemo(() => {
    const manual = parseFloat(bmiManualInput);
    if (!isNaN(manual) && manual > 0) return manual;
    return liveBmiCalc.bmi;
  }, [bmiManualInput, liveBmiCalc.bmi]);

  const effectiveCategory = useMemo(() => {
    if (!effectiveBmi) return 'Normal Weight';
    if (effectiveBmi < 18.5) return 'Underweight';
    if (effectiveBmi < 25) return 'Normal Weight';
    if (effectiveBmi < 30) return 'Overweight';
    return 'Obese';
  }, [effectiveBmi]);

  const suggestedBmr = useMemo(
    () => getSuggestedBmr(effectiveWeightKg, effectiveHeightCm, custAge, custGender),
    [effectiveWeightKg, effectiveHeightCm, custAge, custGender]
  );

  const effectiveTargetWeight = targetWeightInput ? parseFloat(targetWeightInput) : undefined;
  const effectiveBodyFat = bodyFatInput ? parseFloat(bodyFatInput) : undefined;
  const effectiveTargetFat = targetFatInput ? parseFloat(targetFatInput) : undefined;

  const liveHasWeightDiff =
    effectiveWeightKg > 0 &&
    effectiveTargetWeight !== undefined &&
    effectiveTargetWeight > 0 &&
    Math.abs(effectiveWeightKg - effectiveTargetWeight) >= 0.05;

  const liveHasFatDiff =
    effectiveBodyFat !== undefined &&
    effectiveTargetFat !== undefined &&
    effectiveTargetFat > 0 &&
    Math.abs(effectiveBodyFat - effectiveTargetFat) >= 0.05;

  const getCategoryStyle = (category: string) => {
    switch (category) {
      case 'Underweight':
        return { badge: 'bg-sky-100 text-sky-800 border-sky-300' };
      case 'Normal Weight':
        return { badge: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
      case 'Overweight':
        return { badge: 'bg-amber-100 text-amber-900 border-amber-300' };
      case 'Obese':
        return { badge: 'bg-rose-100 text-rose-800 border-rose-300' };
      default:
        return { badge: 'bg-slate-100 text-slate-700 border-slate-300' };
    }
  };

  const bmiGaugePercent = useMemo(() => {
    if (!effectiveBmi) return 0;
    return Math.max(2, Math.min(98, ((effectiveBmi - 14) / (40 - 14)) * 100));
  }, [effectiveBmi]);

  const handleSaveAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!selectedCustomerId) {
      alert('Please select a customer first.');
      return;
    }
    if (!checkDate) {
      alert('Please enter the Assessment Date.');
      return;
    }
    if (effectiveHeightCm <= 0 || effectiveWeightKg <= 0) {
      alert('Please enter valid Height and Weight values.');
      return;
    }

    setIsSaving(true);
    try {
      const saved = addBmiRecord({
        customerId: selectedCustomerId,
        bodyAge: bodyAgeInput ? parseInt(bodyAgeInput, 10) : undefined,
        heightCm: effectiveHeightCm,
        weightKg: effectiveWeightKg,
        bmiOverride: bmiManualInput ? parseFloat(bmiManualInput) : undefined,
        bmr: bmrInput ? parseFloat(bmrInput) : (suggestedBmr || undefined),
        targetWeightKg: effectiveTargetWeight,
        targetFatPercent: effectiveTargetFat,
        bodyFatPercent: effectiveBodyFat,
        visceralFat: visceralFatInput ? parseFloat(visceralFatInput) : undefined,
        chestCm: chestCmInput ? parseFloat(chestCmInput) : undefined,
        waistCm: waistCmInput ? parseFloat(waistCmInput) : undefined,
        hipCm: hipCmInput ? parseFloat(hipCmInput) : undefined,
        notes: healthConditionNotes.trim() || undefined,
        date: checkDate,
      });

      if (saved) {
        setToastMessage(
          `Body Assessment (${formatDate(saved.date)}) saved for ${saved.customerName}!`
        );
        setTimeout(() => setToastMessage(null), 5000);
        setWeightKgInput('');
        setBodyAgeInput('');
        setBodyFatInput('');
        setVisceralFatInput('');
        setBmrInput('');
        setBmiManualInput('');
        setChestCmInput('');
        setWaistCmInput('');
        setHipCmInput('');
      }
    } finally {
      setTimeout(() => setIsSaving(false), 1200);
    }
  };

  const handleOpenEdit = (rec: BmiRecord) => {
    setEditingRecord(rec);
    setEditDate(rec.date || getLocalDateString());
    setEditHeightCm(String(rec.heightCm || ''));
    setEditWeightKg(String(rec.weightKg || ''));
    setEditBodyAge(rec.bodyAge !== undefined ? String(rec.bodyAge) : '');
    setEditFat(rec.bodyFatPercent !== undefined ? String(rec.bodyFatPercent) : '');
    setEditVFat(rec.visceralFat !== undefined ? String(rec.visceralFat) : '');
    setEditBmr(rec.bmr !== undefined ? String(rec.bmr) : '');
    setEditBmiOverride(rec.bmi ? String(rec.bmi) : '');
    setEditChest(rec.chestCm !== undefined ? String(rec.chestCm) : '');
    setEditWaist(rec.waistCm !== undefined ? String(rec.waistCm) : '');
    setEditHip(rec.hipCm !== undefined ? String(rec.hipCm) : '');
    setEditTargetWeight(rec.targetWeightKg !== undefined ? String(rec.targetWeightKg) : '');
    setEditTargetFat(rec.targetFatPercent !== undefined ? String(rec.targetFatPercent) : '');
    setEditNotes(rec.notes || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    const h = parseFloat(editHeightCm) || 0;
    const w = parseFloat(editWeightKg) || 0;
    if (h <= 0 || w <= 0) {
      alert('Please enter valid Height and Weight values.');
      return;
    }

    const updated = updateBmiRecord(editingRecord.id, {
      date: editDate || editingRecord.date,
      heightCm: h,
      weightKg: w,
      bodyAge: editBodyAge !== '' ? parseInt(editBodyAge, 10) : undefined,
      bodyFatPercent: editFat !== '' ? parseFloat(editFat) : undefined,
      visceralFat: editVFat !== '' ? parseFloat(editVFat) : undefined,
      bmr: editBmr !== '' ? parseFloat(editBmr) : undefined,
      bmiOverride: editBmiOverride !== '' ? parseFloat(editBmiOverride) : undefined,
      chestCm: editChest !== '' ? parseFloat(editChest) : undefined,
      waistCm: editWaist !== '' ? parseFloat(editWaist) : undefined,
      hipCm: editHip !== '' ? parseFloat(editHip) : undefined,
      targetWeightKg: editTargetWeight !== '' ? parseFloat(editTargetWeight) : undefined,
      targetFatPercent: editTargetFat !== '' ? parseFloat(editTargetFat) : undefined,
      notes: editNotes.trim() || undefined,
    });

    if (updated) {
      setToastMessage(`Updated assessment (${formatDate(updated.date)}) for ${updated.customerName}!`);
      setTimeout(() => setToastMessage(null), 4000);
    }
    setEditingRecord(null);
  };

  const handleDeleteRecord = (rec: BmiRecord) => {
    if (window.confirm(`Delete body assessment record for "${rec.customerName}" on ${formatDate(rec.date)} (${rec.weightKg} kg)?`)) {
      deleteBmiRecord(rec.id);
      setToastMessage(`Deleted record for ${rec.customerName} (${formatDate(rec.date)}).`);
      setTimeout(() => setToastMessage(null), 4000);
    }
  };

  // Search filtered history records
  const filteredRecords = useMemo(() => {
    const q = historySearch.toLowerCase().trim();
    return bmiRecords.filter(r => {
      if (weeklyCustomerFilter !== 'All' && r.customerId !== weeklyCustomerFilter) return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.includes(q) ||
        r.customerId.toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    });
  }, [bmiRecords, historySearch, weeklyCustomerFilter]);

  // Targeted Weight & Fat List (hide when both Weight & Fat match target or duplicate same Weight & Fat)
  const targetedGoalsList = useMemo(() => {
    const q = targetSearch.toLowerCase().trim();
    const seenPairs = new Set<string>();
    return filteredRecords.filter(rec => {
      const t = computeTargetMetrics(rec);
      if (t.bothSameOrNone) return false;
      const dedupKey = `${rec.customerId}|${rec.weightKg}|${rec.bodyFatPercent ?? 'na'}`;
      if (seenPairs.has(dedupKey)) return false;
      seenPairs.add(dedupKey);
      if (!q) return true;
      return (
        rec.customerName.toLowerCase().includes(q) ||
        rec.customerPhone.includes(q) ||
        rec.customerId.toLowerCase().includes(q)
      );
    });
  }, [filteredRecords, targetSearch]);

  const TARGET_PAGE_SIZE = 15;
  const WEEKLY_PAGE_SIZE = 10;
  const ALL_PAGE_SIZE = 15;

  const targetTotalPages = Math.max(1, Math.ceil(targetedGoalsList.length / TARGET_PAGE_SIZE));
  const safeTargetPage = Math.min(targetPage, targetTotalPages);
  const paginatedTargetedGoals = useMemo(() => {
    const start = (safeTargetPage - 1) * TARGET_PAGE_SIZE;
    return targetedGoalsList.slice(start, start + TARGET_PAGE_SIZE);
  }, [targetedGoalsList, safeTargetPage]);

  // Customer-wise Weekly Results Grouping (chronological oldest -> newest for weekly results progression)
  const weeklyGroupedByCustomer = useMemo(() => {
    const groups: Record<string, { customerName: string; customerPhone: string; customerId: string; records: BmiRecord[] }> = {};
    filteredRecords.forEach(rec => {
      if (!groups[rec.customerId]) {
        groups[rec.customerId] = {
          customerId: rec.customerId,
          customerName: rec.customerName,
          customerPhone: rec.customerPhone,
          records: [],
        };
      }
      groups[rec.customerId].records.push(rec);
    });

    return Object.values(groups).map(g => {
      const sorted = [...g.records].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      return { ...g, records: sorted };
    });
  }, [filteredRecords]);

  const weeklyTotalPages = Math.max(1, Math.ceil(weeklyGroupedByCustomer.length / WEEKLY_PAGE_SIZE));
  const safeWeeklyPage = Math.min(weeklyPage, weeklyTotalPages);
  const paginatedWeeklyCustomers = useMemo(() => {
    const start = (safeWeeklyPage - 1) * WEEKLY_PAGE_SIZE;
    return weeklyGroupedByCustomer.slice(start, start + WEEKLY_PAGE_SIZE);
  }, [weeklyGroupedByCustomer, safeWeeklyPage]);

  const allTotalPages = Math.max(1, Math.ceil(filteredRecords.length / ALL_PAGE_SIZE));
  const safeAllPage = Math.min(allPage, allTotalPages);
  const paginatedAllRecords = useMemo(() => {
    const start = (safeAllPage - 1) * ALL_PAGE_SIZE;
    return filteredRecords.slice(start, start + ALL_PAGE_SIZE);
  }, [filteredRecords, safeAllPage]);

  // Lookup map of customer baseline (1st assessment) for table delta badges
  const customerBaselineMap = useMemo(() => {
    const map: Record<string, BmiRecord> = {};
    bmiRecords.forEach(rec => {
      const existing = map[rec.customerId];
      if (!existing || new Date(rec.date).getTime() < new Date(existing.date).getTime()) {
        map[rec.customerId] = rec;
      }
    });
    return map;
  }, [bmiRecords]);

  const customersWithAssessmentsList = useMemo(() => {
    const existingIds = new Set(customers.map(c => c.id));
    const assessmentIds = new Set(bmiRecords.map(r => r.customerId));
    const list = customers.filter(c => assessmentIds.has(c.id));
    bmiRecords.forEach(r => {
      if (!existingIds.has(r.customerId) && !list.some(item => item.id === r.customerId)) {
        list.push({
          id: r.customerId,
          fullName: r.customerName,
          phone: r.customerPhone,
        } as Customer);
      }
    });
    return list;
  }, [customers, bmiRecords]);

  const handleCloseBillModal = () => {
    setShowBillModal(false);
    if (selectedCustomerId) {
      router.replace(`/body-assessment?customer=${encodeURIComponent(selectedCustomerId)}`);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-950 text-gold-300 border border-gold-400/50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center space-x-3 text-sm font-bold animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#031d15] via-[#052b20] to-[#031d15] rounded-3xl p-6 text-white border border-emerald-800/60 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-2.5 mb-1.5">
              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-gold-500/20 text-gold-400 border border-gold-400/30 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-gold-400" /> Weekly Body Assessment
              </span>
              <span className="text-xs font-bold text-emerald-300 bg-emerald-900/60 px-3 py-1 rounded-full border border-emerald-700/50">
                1st Baseline • Weekly Check-ins • Results Tracker
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              Body Assessment &amp; Weekly Results
            </h1>
            <p className="text-xs md:text-sm text-emerald-200/80 mt-1 max-w-2xl font-medium">
              Enter customer body metrics on manual assessment dates and track week-over-week fat, weight, BMI, BMR, and inch-loss progress.
            </p>
          </div>

          <div className="flex items-center space-x-2.5">
            {selectedCustomerLatestBill && (
              <button
                type="button"
                onClick={() => {
                  setBillInvoice(selectedCustomerLatestBill);
                  setShowBillModal(true);
                }}
                className="px-4 py-2.5 rounded-2xl bg-gold-500 hover:bg-gold-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-gold-500/20 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Enrollment Bill</span>
              </button>
            )}
            <Link
              href="/customers"
              className="px-4 py-2.5 rounded-2xl bg-emerald-900/60 hover:bg-emerald-800 text-emerald-100 font-bold text-xs border border-emerald-700/60 flex items-center gap-1.5 transition-all"
            >
              <span>Customer Registry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Assessment Form + Live Readout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Body Assessment Form (8 cols) */}
        <form onSubmit={handleSaveAssessment} className="lg:col-span-8 bg-white rounded-3xl p-6 border border-emerald-100/90 shadow-sm space-y-6">
          {/* Customer & Manual Date Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-emerald-100">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Select Customer *
              </label>
              <SearchableCustomerSelect
                customers={customers}
                value={selectedCustomerId}
                onChange={(customerId) => {
                  setSelectedCustomerId(customerId);
                  setHeightCmInput('');
                  setTargetWeightInput('');
                  setTargetFatInput('');
                  setHealthConditionNotes('');
                }}
                placeholder="-- Search Registered Member (Name, Phone, ID) --"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-gold-600" />
                <span>Assessment Date (Manual) *</span>
              </label>
              <input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-gold-300 bg-amber-50/30 text-xs font-black text-slate-900"
              />
            </div>
          </div>

          {/* 1st Baseline Snapshot Strip if customer already has assessments */}
          {selectedCustomer && firstBaseline && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-emerald-950 uppercase tracking-wider text-[11px]">
                  Week {selectedCustomerHistory.length + 1} Check-In • 1st Baseline ({formatDate(firstBaseline.date)})
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {selectedCustomerHistory.length} Previous Entry{selectedCustomerHistory.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700 font-semibold">
                <span>1st Weight: <strong>{firstBaseline.weightKg} kg</strong></span>
                {firstBaseline.bodyFatPercent !== undefined && (
                  <span>1st Fat: <strong>{firstBaseline.bodyFatPercent}%</strong></span>
                )}
                {firstBaseline.bmi && <span>1st BMI: <strong>{firstBaseline.bmi}</strong></span>}
                {firstBaseline.waistCm && <span>1st Waist: <strong>{firstBaseline.waistCm} cm</strong></span>}
                {latestPrevious && latestPrevious.id !== firstBaseline.id && (
                  <span className="text-emerald-800 font-bold">
                    • Last Week ({formatDate(latestPrevious.date)}): {latestPrevious.weightKg} kg
                  </span>
                )}
              </div>
            </div>
          )}

          {/* SECTION 1: Body Composition & Measurements */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-brand-600" />
              <span>1. Body Composition &amp; Measurements</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-emerald-50/40 p-4 rounded-2xl border border-emerald-100">
              {/* Height */}
              <div className="col-span-2 sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase flex items-center gap-1">
                    <Ruler className="w-3 h-3 text-brand-600" /> Height *
                  </label>
                  <div className="flex items-center space-x-1 bg-white p-0.5 rounded-md border border-slate-200 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setHeightMode('cm')}
                      className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${heightMode === 'cm' ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
                    >
                      cm
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeightMode('ft')}
                      className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${heightMode === 'ft' ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
                    >
                      ft/in
                    </button>
                  </div>
                </div>
                {heightMode === 'cm' ? (
                  <input
                    type="number"
                    step="0.1"
                    min="50"
                    max="250"
                    value={heightCmInput}
                    onChange={(e) => setHeightCmInput(e.target.value)}
                    placeholder="e.g. 168.3 cm"
                    required
                    className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-black text-slate-900"
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={heightFeet}
                      onChange={(e) => setHeightFeet(e.target.value)}
                      placeholder="ft (5)"
                      required
                      className="w-full px-2.5 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-black text-slate-900"
                    />
                    <input
                      type="number"
                      min="0"
                      max="11"
                      value={heightInches}
                      onChange={(e) => setHeightInches(e.target.value)}
                      placeholder="in (6)"
                      className="w-full px-2.5 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-black text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Weight */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Weight (kg) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="15"
                  max="350"
                  value={weightKgInput}
                  onChange={(e) => setWeightKgInput(e.target.value)}
                  placeholder="e.g. 139.6"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-black text-slate-900"
                />
              </div>

              {/* Body Age */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Body Age</label>
                <input
                  type="number"
                  min="10"
                  max="120"
                  value={bodyAgeInput}
                  onChange={(e) => setBodyAgeInput(e.target.value)}
                  placeholder="e.g. 48"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>

              {/* Fat % */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Fat (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="80"
                  value={bodyFatInput}
                  onChange={(e) => setBodyFatInput(e.target.value)}
                  placeholder="e.g. 54.2"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>

              {/* V.Fat */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">V.Fat (Visceral)</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="60"
                  value={visceralFatInput}
                  onChange={(e) => setVisceralFatInput(e.target.value)}
                  placeholder="e.g. 18"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>

              {/* BMR */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase">BMR (kcal)</label>
                  {suggestedBmr && !bmrInput && (
                    <button
                      type="button"
                      onClick={() => setBmrInput(String(suggestedBmr))}
                      className="text-[9px] font-black text-brand-700 hover:underline cursor-pointer"
                    >
                      Est {suggestedBmr}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="1"
                  min="500"
                  max="5000"
                  value={bmrInput}
                  onChange={(e) => setBmrInput(e.target.value)}
                  placeholder={suggestedBmr ? String(suggestedBmr) : 'e.g. 1743'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>

              {/* BMI (Auto or Override) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  BMI {liveBmiCalc.bmi > 0 ? `(Auto: ${liveBmiCalc.bmi})` : ''}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="10"
                  max="80"
                  value={bmiManualInput}
                  onChange={(e) => setBmiManualInput(e.target.value)}
                  placeholder={liveBmiCalc.bmi > 0 ? String(liveBmiCalc.bmi) : 'e.g. 48.3'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-emerald-800"
                />
              </div>

              {/* Chest, Waist, Hip */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Chest (cm)</label>
                <input
                  type="number"
                  step="0.1"
                  min="30"
                  max="250"
                  value={chestCmInput}
                  onChange={(e) => setChestCmInput(e.target.value)}
                  placeholder="e.g. 125"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Waist (cm)</label>
                <input
                  type="number"
                  step="0.1"
                  min="30"
                  max="250"
                  value={waistCmInput}
                  onChange={(e) => setWaistCmInput(e.target.value)}
                  placeholder="e.g. 135"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Hip (cm)</label>
                <input
                  type="number"
                  step="0.1"
                  min="30"
                  max="250"
                  value={hipCmInput}
                  onChange={(e) => setHipCmInput(e.target.value)}
                  placeholder="e.g. 152"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: Targeted Weight & Fat Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
              <Target className="w-4 h-4 text-gold-600" />
              <span>2. Targeted Weight &amp; Fat Goals</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-amber-50/50 p-4 rounded-2xl border border-gold-300/60">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Targeted Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="20"
                  max="250"
                  value={targetWeightInput}
                  onChange={(e) => setTargetWeightInput(e.target.value)}
                  placeholder="e.g. 66"
                  className="w-full px-3 py-2 rounded-xl border border-gold-300 bg-white text-xs font-black text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Targeted Fat (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="5"
                  max="60"
                  value={targetFatInput}
                  onChange={(e) => setTargetFatInput(e.target.value)}
                  placeholder={custGender === 'Male' ? 'e.g. 18%' : 'e.g. 25%'}
                  className="w-full px-3 py-2 rounded-xl border border-gold-300 bg-white text-xs font-black text-slate-900"
                />
              </div>
              <p className="sm:col-span-2 text-[10px] text-amber-900 font-semibold">
                Note: Targeted Weight &amp; Fat appear in the Targets list below. If both current &amp; target values are identical, the entry is omitted.
              </p>
            </div>
          </div>

          {/* SECTION 3: Health Condition Note */}
          <div className="space-y-1.5">
            <label className="block text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-brand-600" />
              <span>Health condition before using the products</span>
            </label>
            <textarea
              rows={2}
              value={healthConditionNotes}
              onChange={(e) => setHealthConditionNotes(e.target.value)}
              placeholder="Describe member's health condition before starting the nutrition products (e.g. joint pain, acidity, thyroid, fatigue, BP, diabetes)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 text-xs text-slate-900 bg-emerald-50/20 focus:bg-white outline-none resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className={`px-6 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-emerald-700 hover:from-brand-500 hover:to-emerald-600 text-white font-black text-xs shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all active:scale-95 ${
                isSaving ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-gold-300" />
              <span>{isSaving ? 'Saving...' : 'Save Body Assessment'}</span>
            </button>
          </div>
        </form>

        {/* Right: Live BMI & Target Card (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-gradient-to-br from-forest-950 via-forest-900 to-brand-950 rounded-3xl p-6 text-white border border-emerald-800/70 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gold-400 flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-gold-400" /> Live Body Index
              </span>
              {effectiveBmi > 0 && (
                <span className={`px-3 py-1 rounded-full text-xs font-black border ${getCategoryStyle(effectiveCategory).badge}`}>
                  {effectiveCategory}
                </span>
              )}
            </div>

            <div className="text-center py-4 bg-white/5 rounded-2xl border border-white/10">
              <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-300/80">Body Mass Index (BMI)</p>
              <p className="text-5xl font-black text-white mt-1 font-mono">
                {effectiveBmi > 0 ? effectiveBmi.toFixed(1) : '--.-'}
              </p>
              <p className="text-xs text-emerald-200/80 mt-1">
                {effectiveHeightCm > 0 ? `${effectiveHeightCm} cm` : 'Height --'} • {effectiveWeightKg > 0 ? `${effectiveWeightKg} kg` : 'Weight --'}
              </p>
            </div>

            <div className="space-y-2">
              <div className="relative h-3.5 rounded-full overflow-hidden flex">
                <div className="w-[18%] bg-sky-400" title="Underweight < 18.5" />
                <div className="w-[25%] bg-emerald-500" title="Normal 18.5 - 24.9" />
                <div className="w-[19%] bg-amber-400" title="Overweight 25 - 29.9" />
                <div className="w-[38%] bg-rose-500" title="Obese 30+" />
                {effectiveBmi > 0 && (
                  <div
                    className="absolute top-0 bottom-0 w-1.5 bg-white ring-2 ring-slate-950 rounded-full transition-all duration-300"
                    style={{ left: `calc(${bmiGaugePercent}% - 3px)` }}
                  />
                )}
              </div>
              <div className="flex justify-between text-[10px] font-bold text-emerald-200/70">
                <span>&lt;18.5</span>
                <span>18.5-24.9</span>
                <span>25-29.9</span>
                <span>30+</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-emerald-800/60">
              <div className="bg-emerald-950/60 p-3 rounded-2xl border border-emerald-800/60">
                <p className="text-[10px] font-bold uppercase text-gold-400">Est. BMR</p>
                <p className="font-black text-emerald-300 text-sm mt-0.5">
                  {bmrInput ? `${bmrInput} kcal` : suggestedBmr ? `${suggestedBmr} kcal` : '--'}
                </p>
              </div>
              <div className="bg-emerald-950/60 p-3 rounded-2xl border border-emerald-800/60">
                <p className="text-[10px] font-bold uppercase text-gold-400">Check Date</p>
                <p className="font-black text-white text-xs mt-1">{formatDate(checkDate)}</p>
              </div>
            </div>

            {(liveHasWeightDiff || liveHasFatDiff) && (
              <div className="bg-amber-500/15 border border-gold-400/40 rounded-2xl p-3.5 space-y-1.5 text-xs">
                <p className="text-[10px] font-black uppercase tracking-wider text-gold-300">
                  Target Goals Preview
                </p>
                {liveHasWeightDiff && (
                  <p className="font-bold text-white">
                    Targeted Weight: <span className="text-gold-300">{effectiveTargetWeight} kg</span>{' '}
                    ({(effectiveTargetWeight! - effectiveWeightKg) > 0 ? '+' : ''}
                    {Math.round((effectiveTargetWeight! - effectiveWeightKg) * 10) / 10} kg)
                  </p>
                )}
                {liveHasFatDiff && (
                  <p className="font-bold text-white">
                    Targeted Fat: <span className="text-gold-300">{effectiveTargetFat}%</span>{' '}
                    ({(effectiveTargetFat! - effectiveBodyFat!) > 0 ? '+' : ''}
                    {Math.round((effectiveTargetFat! - effectiveBodyFat!) * 10) / 10}%)
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION A: TARGETED WEIGHT & FAT LIST */}
      <div className="bg-white rounded-3xl shadow-sm border border-gold-200/90 overflow-hidden">
        <div className="p-5 border-b border-gold-200/70 bg-gradient-to-r from-amber-50/70 via-white to-emerald-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Target className="w-5 h-5 text-gold-600" />
              <span>Targeted Weight &amp; Fat List</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-gold-100 text-amber-900 border border-gold-300 font-bold">
                {targetedGoalsList.length} Active Targets
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Members with active Weight or Fat targets. Entries where current &amp; target values are identical are automatically omitted.
            </p>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={targetSearch}
              onChange={(e) => setTargetSearch(e.target.value)}
              placeholder="Search target list..."
              className="pl-8 pr-7 py-2 rounded-xl text-xs bg-white border border-gold-200 focus:border-brand-500 outline-none w-52 font-medium text-slate-800"
            />
            {targetSearch && (
              <button
                type="button"
                onClick={() => setTargetSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-amber-50/50 border-b border-gold-200/60 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Current → Target Weight</th>
                <th className="py-3.5 px-4">Targeted Weight</th>
                <th className="py-3.5 px-4">Current → Target Fat</th>
                <th className="py-3.5 px-4">Targeted Fat</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedTargetedGoals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    <Flame className="w-8 h-8 mx-auto text-amber-200 mb-1.5" />
                    <p className="font-bold text-slate-600">No differing Targeted Weight or Fat entries</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Targets appear here when Targeted Weight differs from Current Weight or Target Fat differs from Current Fat.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedTargetedGoals.map(rec => {
                  const t = computeTargetMetrics(rec);
                  return (
                    <tr key={`target-${rec.id}`} className="hover:bg-amber-50/20 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-black text-slate-900">{rec.customerName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{rec.customerPhone} • {rec.customerId}</p>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">{formatDate(rec.date)}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-800">
                        {rec.weightKg} kg {t.effectiveTargetWeight ? `→ ${t.effectiveTargetWeight} kg` : ''}
                      </td>
                      <td className="py-3.5 px-4">
                        {t.hasWeightGoal ? (
                          <span className={`px-2.5 py-1 rounded-xl font-black text-xs border ${
                            t.weightDelta < 0
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-sky-100 text-sky-900 border-sky-300'
                          }`}>
                            {t.weightDelta > 0 ? `+${t.weightDelta} kg Gain` : `${t.weightDelta} kg Lose`} (Goal: {t.effectiveTargetWeight} kg)
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-800">
                        {rec.bodyFatPercent !== undefined ? `${rec.bodyFatPercent}%` : '—'}
                        {t.effectiveTargetFat ? ` → ${t.effectiveTargetFat}%` : ''}
                      </td>
                      <td className="py-3.5 px-4">
                        {t.hasFatGoal ? (
                          <span className="px-2.5 py-1 rounded-xl font-black text-xs bg-rose-50 text-rose-800 border border-rose-200">
                            {t.fatDelta > 0 ? `+${t.fatDelta}%` : `${t.fatDelta}%`} (Goal: {t.effectiveTargetFat}%)
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(rec)}
                            className="p-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer transition-colors"
                            title="Edit assessment"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(rec)}
                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer transition-colors"
                            title="Delete assessment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {targetedGoalsList.length > TARGET_PAGE_SIZE && (
          <div className="px-5 py-3 bg-amber-50/40 border-t border-gold-200/60 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-semibold">
              Showing {(safeTargetPage - 1) * TARGET_PAGE_SIZE + 1}–{Math.min(safeTargetPage * TARGET_PAGE_SIZE, targetedGoalsList.length)} of {targetedGoalsList.length}
            </span>
            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                disabled={safeTargetPage <= 1}
                onClick={() => setTargetPage(p => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-gold-200 bg-white text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center space-x-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 font-black text-slate-800">
                Page {safeTargetPage} / {targetTotalPages}
              </span>
              <button
                type="button"
                disabled={safeTargetPage >= targetTotalPages}
                onClick={() => setTargetPage(p => Math.min(targetTotalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-gold-200 bg-white text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center space-x-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SECTION B: BODY ASSESSMENT COMPLETE RECORDS & WEEKLY RESULTS */}
      <div className="bg-white rounded-3xl shadow-sm border border-emerald-100/80 overflow-hidden">
        <div className="p-5 border-b border-emerald-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-brand-600" />
              <span>Body Assessment Complete Records &amp; Weekly Results</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                {bmiRecords.length} Entries
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare 1st baseline vs weekly check-ins to see exact weight, fat, BMI, and inch results week by week.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher: Weekly Results vs All Records Table */}
            <div className="flex items-center space-x-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setRecordViewMode('weekly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  recordViewMode === 'weekly'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Weekly Results View
              </button>
              <button
                type="button"
                onClick={() => setRecordViewMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  recordViewMode === 'all'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Entries Table
              </button>
            </div>

            {/* Searchable Customer Filter */}
            <div className="w-64">
              <SearchableCustomerSelect
                customers={customersWithAssessmentsList}
                value={weeklyCustomerFilter === 'All' ? '' : weeklyCustomerFilter}
                onChange={(id) => setWeeklyCustomerFilter(id || 'All')}
                placeholder="Filter by Member (All)..."
              />
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search name, phone, ID or condition..."
                className="pl-8 pr-7 py-2.5 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand-500 outline-none w-60 font-medium text-slate-800"
              />
              {historySearch && (
                <button
                  type="button"
                  onClick={() => setHistorySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* WEEKLY RESULTS VIEW (Grouped Customer-by-Customer Week Timeline) */}
        {recordViewMode === 'weekly' ? (
          <div className="p-5 space-y-5">
            {paginatedWeeklyCustomers.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <Scale className="w-9 h-9 mx-auto text-emerald-200 mb-2" />
                <p className="font-bold text-slate-600">No Body Assessments match your search</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Save the first assessment above or clear search filters to view all members.
                </p>
              </div>
            ) : (
              paginatedWeeklyCustomers.map(group => {
                const baseline = group.records[0];
                const latest = group.records[group.records.length - 1];
                const overallWeightDelta = formatDelta(latest.weightKg, baseline.weightKg, ' kg');
                const overallFatDelta = formatDelta(latest.bodyFatPercent, baseline.bodyFatPercent, '%');
                const overallWaistDelta = formatDelta(latest.waistCm, baseline.waistCm, ' cm');
                const healthNote = group.records.find(r => r.notes)?.notes;

                return (
                  <div
                    key={group.customerId}
                    className="rounded-3xl border border-emerald-200/80 bg-emerald-50/20 overflow-hidden shadow-2xs"
                  >
                    {/* Customer Weekly Summary Header */}
                    <div className="p-4 bg-gradient-to-r from-emerald-950 via-forest-900 to-emerald-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-white">{group.customerName}</h3>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-emerald-200">
                            {group.customerPhone} • {group.customerId}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gold-500/20 text-gold-300 border border-gold-400/40">
                            {group.records.length} Week{group.records.length > 1 ? 's' : ''} Recorded
                          </span>
                        </div>
                        {healthNote && (
                          <p className="text-[11px] text-amber-200 mt-1 font-medium">
                            <strong>Health condition before using the products:</strong> {healthNote}
                          </p>
                        )}
                      </div>

                      {/* Overall Results Badges (Latest vs 1st Check) */}
                      {group.records.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-emerald-300 font-bold mr-1">Total Result:</span>
                          {overallWeightDelta && (
                            <span className={`px-2.5 py-1 rounded-xl font-black flex items-center gap-1 ${
                              overallWeightDelta.improved ? 'bg-emerald-500 text-slate-950' : 'bg-amber-400 text-slate-950'
                            }`}>
                              {overallWeightDelta.improved ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                              Wt {overallWeightDelta.text}
                            </span>
                          )}
                          {overallFatDelta && (
                            <span className={`px-2.5 py-1 rounded-xl font-black ${
                              overallFatDelta.improved ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
                            }`}>
                              Fat {overallFatDelta.text}
                            </span>
                          )}
                          {overallWaistDelta && (
                            <span className={`px-2.5 py-1 rounded-xl font-black ${
                              overallWaistDelta.improved ? 'bg-gold-400 text-slate-950' : 'bg-amber-400 text-slate-950'
                            }`}>
                              Waist {overallWaistDelta.text}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Week-by-Week Rows */}
                    <div className="overflow-x-auto bg-white">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                            <th className="py-2.5 px-3">Week / Date</th>
                            <th className="py-2.5 px-3">Height &amp; Weight</th>
                            <th className="py-2.5 px-3">Fat %</th>
                            <th className="py-2.5 px-3">V.Fat</th>
                            <th className="py-2.5 px-3">BMR</th>
                            <th className="py-2.5 px-3">Body Age</th>
                            <th className="py-2.5 px-3">BMI</th>
                            <th className="py-2.5 px-3">Chest / Waist / Hip</th>
                            <th className="py-2.5 px-3">Weekly Result vs 1st</th>
                            <th className="py-2.5 px-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.records.map((rec, idx) => {
                            const isFirst = idx === 0;
                            const prev = idx > 0 ? group.records[idx - 1] : null;
                            const wtVsFirst = !isFirst ? formatDelta(rec.weightKg, baseline.weightKg, ' kg') : null;
                            const wtVsPrev = prev ? formatDelta(rec.weightKg, prev.weightKg, ' kg') : null;
                            const fatVsFirst = !isFirst ? formatDelta(rec.bodyFatPercent, baseline.bodyFatPercent, '%') : null;
                            const waistVsFirst = !isFirst ? formatDelta(rec.waistCm, baseline.waistCm, ' cm') : null;
                            const st = getCategoryStyle(rec.category);

                            return (
                              <tr key={rec.id} className={isFirst ? 'bg-emerald-50/30' : 'hover:bg-slate-50'}>
                                <td className="py-3 px-3">
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                    isFirst ? 'bg-emerald-800 text-gold-300' : 'bg-gold-100 text-amber-900'
                                  }`}>
                                    {isFirst ? '1st Baseline' : `Week ${idx + 1}`}
                                  </span>
                                  <p className="font-bold text-slate-800 mt-1">{formatDate(rec.date)}</p>
                                </td>

                                <td className="py-3 px-3">
                                  <p className="font-black text-slate-900">{rec.weightKg} kg</p>
                                  <p className="text-[10px] text-slate-500">{rec.heightCm} cm</p>
                                  {wtVsPrev && (
                                    <span className={`text-[10px] font-black ${wtVsPrev.improved ? 'text-emerald-700' : 'text-rose-600'}`}>
                                      ({wtVsPrev.text} vs prev)
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-3 font-bold text-slate-800">
                                  {rec.bodyFatPercent !== undefined ? `${rec.bodyFatPercent}%` : '—'}
                                </td>

                                <td className="py-3 px-3 font-bold text-slate-800">
                                  {rec.visceralFat !== undefined ? rec.visceralFat : '—'}
                                </td>

                                <td className="py-3 px-3 font-bold text-slate-800">
                                  {rec.bmr !== undefined ? rec.bmr : '—'}
                                </td>

                                <td className="py-3 px-3 font-bold text-slate-800">
                                  {rec.bodyAge !== undefined ? rec.bodyAge : '—'}
                                </td>

                                <td className="py-3 px-3">
                                  <span className="font-black font-mono text-slate-900">{rec.bmi.toFixed(1)}</span>
                                  <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-black border ${st.badge}`}>
                                    {rec.category}
                                  </span>
                                </td>

                                <td className="py-3 px-3 text-[11px] text-slate-700">
                                  {rec.chestCm || rec.waistCm || rec.hipCm ? (
                                    <span>
                                      {rec.chestCm ?? '—'} / {rec.waistCm ?? '—'} / {rec.hipCm ?? '—'} cm
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>

                                <td className="py-3 px-3">
                                  {isFirst ? (
                                    <span className="text-[10px] font-bold text-slate-400">Starting Point</span>
                                  ) : (
                                    <div className="flex flex-wrap gap-1">
                                      {wtVsFirst && (
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                          wtVsFirst.improved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                                        }`}>
                                          Wt: {wtVsFirst.text}
                                        </span>
                                      )}
                                      {fatVsFirst && (
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                          fatVsFirst.improved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                                        }`}>
                                          Fat: {fatVsFirst.text}
                                        </span>
                                      )}
                                      {waistVsFirst && (
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                          waistVsFirst.improved ? 'bg-gold-100 text-amber-900' : 'bg-rose-100 text-rose-700'
                                        }`}>
                                          Waist: {waistVsFirst.text}
                                        </span>
                                      )}
                                      {!wtVsFirst && !fatVsFirst && !waistVsFirst && (
                                        <span className="text-[10px] text-slate-400">No change</span>
                                      )}
                                    </div>
                                  )}
                                </td>

                                <td className="py-3 px-3 text-right">
                                  <div className="inline-flex items-center space-x-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(rec)}
                                      className="p-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer transition-colors"
                                      title="Edit this week's assessment"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteRecord(rec)}
                                      className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer transition-colors"
                                      title="Delete this duplicate/erroneous entry"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}

            {weeklyGroupedByCustomer.length > WEEKLY_PAGE_SIZE && (
              <div className="pt-2 flex items-center justify-between text-xs border-t border-emerald-100">
                <span className="text-slate-600 font-semibold">
                  Showing {(safeWeeklyPage - 1) * WEEKLY_PAGE_SIZE + 1}–{Math.min(safeWeeklyPage * WEEKLY_PAGE_SIZE, weeklyGroupedByCustomer.length)} of {weeklyGroupedByCustomer.length} members
                </span>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    disabled={safeWeeklyPage <= 1}
                    onClick={() => setWeeklyPage(p => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center space-x-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-2 font-black text-slate-800">
                    Page {safeWeeklyPage} / {weeklyTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeWeeklyPage >= weeklyTotalPages}
                    onClick={() => setWeeklyPage(p => Math.min(weeklyTotalPages, p + 1))}
                    className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center space-x-1"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ALL ENTRIES TABLE VIEW */
          <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-emerald-50/40 border-b border-emerald-100 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Assessment Date</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Height &amp; Weight</th>
                  <th className="py-3.5 px-4">Fat / V.Fat / BMR / Body Age</th>
                  <th className="py-3.5 px-4">BMI Status</th>
                  <th className="py-3.5 px-4">Chest / Waist / Hip</th>
                  <th className="py-3.5 px-4">Health Condition &amp; Targets</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedAllRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <Scale className="w-9 h-9 mx-auto text-emerald-200 mb-2" />
                      <p className="font-bold text-slate-600">No Body Assessments recorded yet</p>
                      <p className="text-xs text-slate-400 mt-0.5">Save an assessment above to start tracking weekly results.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedAllRecords.map(rec => {
                    const st = getCategoryStyle(rec.category);
                    const t = computeTargetMetrics(rec);
                    const base = customerBaselineMap[rec.customerId];
                    const wtDiff = base && base.id !== rec.id ? formatDelta(rec.weightKg, base.weightKg, ' kg') : null;

                    return (
                      <tr key={rec.id} className="hover:bg-emerald-50/20 transition-colors align-top">
                        <td className="py-3.5 px-4 font-bold text-slate-800">
                          {formatDate(rec.date)}
                        </td>

                        <td className="py-3.5 px-4">
                          <p className="font-black text-slate-900">{rec.customerName}</p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {rec.customerPhone} • {rec.customerId}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 space-y-0.5">
                          <p className="font-bold text-slate-900">{rec.heightCm} cm • {rec.weightKg} kg</p>
                          {wtDiff && (
                            <span className={`inline-block text-[10px] font-black px-1.5 py-0.5 rounded ${
                              wtDiff.improved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                            }`}>
                              {wtDiff.text} vs 1st
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-[11px] text-slate-700 space-y-0.5">
                          <p>
                            Fat: <strong>{rec.bodyFatPercent !== undefined ? `${rec.bodyFatPercent}%` : '—'}</strong> • V.Fat:{' '}
                            <strong>{rec.visceralFat !== undefined ? rec.visceralFat : '—'}</strong>
                          </p>
                          <p>
                            BMR: <strong>{rec.bmr !== undefined ? `${rec.bmr}` : '—'}</strong> • Body Age:{' '}
                            <strong>{rec.bodyAge !== undefined ? rec.bodyAge : '—'}</strong>
                          </p>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-sm text-slate-900 font-mono">{rec.bmi.toFixed(1)}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${st.badge}`}>
                              {rec.category}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-[11px] text-slate-700 space-y-0.5">
                          {rec.chestCm || rec.waistCm || rec.hipCm ? (
                            <>
                              {rec.chestCm && <p>Chest: <strong>{rec.chestCm}</strong></p>}
                              {rec.waistCm && <p>Waist: <strong>{rec.waistCm}</strong></p>}
                              {rec.hipCm && <p>Hip: <strong>{rec.hipCm}</strong></p>}
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 space-y-1 max-w-xs">
                          {rec.notes && (
                            <p className="text-[11px] text-slate-700 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">
                              <span className="font-bold text-slate-900">Before Condition:</span> {rec.notes}
                            </p>
                          )}
                          {!t.bothSameOrNone && (
                            <div className="flex flex-wrap gap-1">
                              {t.hasWeightGoal && (
                                <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200">
                                  Target Wt: {t.effectiveTargetWeight} kg ({t.weightDelta > 0 ? '+' : ''}{t.weightDelta} kg)
                                </span>
                              )}
                              {t.hasFatGoal && (
                                <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-rose-50 text-rose-800 border border-rose-200">
                                  Target Fat: {t.effectiveTargetFat}% ({t.fatDelta > 0 ? '+' : ''}{t.fatDelta}%)
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(rec)}
                              className="p-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer transition-colors"
                              title="Edit assessment"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(rec)}
                              className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer transition-colors"
                              title="Delete assessment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {filteredRecords.length > ALL_PAGE_SIZE && (
            <div className="px-5 py-3 bg-emerald-50/40 border-t border-emerald-100 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-semibold">
                Showing {(safeAllPage - 1) * ALL_PAGE_SIZE + 1}–{Math.min(safeAllPage * ALL_PAGE_SIZE, filteredRecords.length)} of {filteredRecords.length} entries
              </span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  disabled={safeAllPage <= 1}
                  onClick={() => setAllPage(p => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center space-x-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-black text-slate-800">
                  Page {safeAllPage} / {allTotalPages}
                </span>
                <button
                  type="button"
                  disabled={safeAllPage >= allTotalPages}
                  onClick={() => setAllPage(p => Math.min(allTotalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center space-x-1"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          </>
        )}
      </div>

      {/* Edit Body Assessment Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-emerald-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-[#031d15] to-[#063326] p-5 text-white flex items-center justify-between border-b border-emerald-800">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-gold-500/20 text-gold-300 border border-gold-400/40">
                  Edit Body Assessment
                </span>
                <h3 className="text-base font-black text-white mt-1">
                  {editingRecord.customerName} ({editingRecord.customerPhone})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Assessment Date *</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Height (cm) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={editHeightCm}
                    onChange={(e) => setEditHeightCm(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Weight (kg) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={editWeightKg}
                    onChange={(e) => setEditWeightKg(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 font-black text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Fat (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editFat}
                    onChange={(e) => setEditFat(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">V.Fat</label>
                  <input
                    type="number"
                    step="0.5"
                    value={editVFat}
                    onChange={(e) => setEditVFat(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">BMR (kcal)</label>
                  <input
                    type="number"
                    step="1"
                    value={editBmr}
                    onChange={(e) => setEditBmr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Body Age</label>
                  <input
                    type="number"
                    value={editBodyAge}
                    onChange={(e) => setEditBodyAge(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">BMI</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editBmiOverride}
                    onChange={(e) => setEditBmiOverride(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Chest (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editChest}
                    onChange={(e) => setEditChest(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Waist (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editWaist}
                    onChange={(e) => setEditWaist(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Hip (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editHip}
                    onChange={(e) => setEditHip(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Targeted Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editTargetWeight}
                    onChange={(e) => setEditTargetWeight(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gold-300 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Targeted Fat (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editTargetFat}
                    onChange={(e) => setEditTargetFat(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gold-300 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Health condition before using the products
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 text-xs text-slate-900 resize-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-emerald-700 hover:from-brand-500 hover:to-emerald-600 text-white font-black shadow-md cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Registration Enrollment Bill Modal */}
      <InvoiceModal
        isOpen={showBillModal}
        invoice={billInvoice}
        onClose={handleCloseBillModal}
        closeButtonLabel="Continue to Body Assessment →"
      />
    </div>
  );
}

export default function BodyAssessmentPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-slate-500">Loading Body Assessment Station...</div>}>
      <BodyAssessmentContent />
    </Suspense>
  );
}
