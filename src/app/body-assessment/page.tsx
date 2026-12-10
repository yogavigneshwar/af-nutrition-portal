'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Activity, Scale, Ruler, Calculator, CheckCircle2,
  Printer, Search, ArrowRight, HeartPulse, Users, Target, Flame
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { calculateBmi, formatDate, getLocalDateString } from '../../lib/utils';
import { BmiRecord, Invoice } from '../../types';
import { InvoiceModal } from '../../components/common/InvoiceModal';

function getSuggestedIdealWeight(heightCm: number, gender: string): number | null {
  if (!heightCm || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  // Standard mid-BMI ~ 22 for Female, 22.5 for Male
  const factor = gender === 'Male' ? 22.5 : 22;
  return Math.round(factor * heightM * heightM * 10) / 10;
}

function getSuggestedBmr(weightKg: number, heightCm: number, age: number, gender: string): number | null {
  if (!weightKg || !heightCm || !age) return null;
  // Mifflin-St Jeor equation
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(gender === 'Male' ? base + 5 : base - 161);
}

function computeTargetMetrics(rec: BmiRecord) {
  const effectiveTargetWeight = rec.targetWeightKg ?? rec.idealWeightKg;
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

function BodyAssessmentContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const paramCustomerId = searchParams.get('customer') || '';
  const paramBillId = searchParams.get('bill') || '';

  const { customers, invoices, bmiRecords, addBmiRecord } = useApp();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(paramCustomerId);
  const [checkDate, setCheckDate] = useState<string>(getLocalDateString());

  // Personal, Joining & Family Details (from card)
  const [dateOfJoining, setDateOfJoining] = useState<string>('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Female');
  const [ageInput, setAgeInput] = useState<string>('');
  const [occupation, setOccupation] = useState<string>('');
  const [spouseName, setSpouseName] = useState<string>('');
  const [spouseDob, setSpouseDob] = useState<string>('');
  const [spouseOccupation, setSpouseOccupation] = useState<string>('');
  const [noOfKids, setNoOfKids] = useState<string>('');
  const [kidsDob, setKidsDob] = useState<string>('');
  const [anniversaryDate, setAnniversaryDate] = useState<string>('');

  // Body Composition & Metabolic Details (from card)
  const [heightMode, setHeightMode] = useState<'cm' | 'ft'>('cm');
  const [heightCmInput, setHeightCmInput] = useState<string>('');
  const [heightFeet, setHeightFeet] = useState<string>('');
  const [heightInches, setHeightInches] = useState<string>('');
  const [weightKgInput, setWeightKgInput] = useState<string>('');
  const [idealWeightInput, setIdealWeightInput] = useState<string>('');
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
  const [assessmentNotes, setAssessmentNotes] = useState<string>('');

  const [historySearch, setHistorySearch] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const selectedCustomerLatestBill = useMemo(() => {
    if (!selectedCustomer) return null;
    return invoices.find(inv => inv.customerId === selectedCustomer.id) || null;
  }, [selectedCustomer, invoices]);

  // Populate profile & family fields when customer changes
  useEffect(() => {
    if (!selectedCustomer) return;
    setDateOfJoining(selectedCustomer.startDate || getLocalDateString());
    setGender(selectedCustomer.gender || 'Female');
    setAgeInput(selectedCustomer.age ? String(selectedCustomer.age) : '');
    setOccupation(selectedCustomer.occupation || '');
    setSpouseName(selectedCustomer.spouseName || '');
    setSpouseDob(selectedCustomer.spouseDob || '');
    setSpouseOccupation(selectedCustomer.spouseOccupation || '');
    setNoOfKids(selectedCustomer.noOfKids !== undefined ? String(selectedCustomer.noOfKids) : '');
    setKidsDob(selectedCustomer.kidsDob || '');
    setAnniversaryDate(selectedCustomer.anniversaryDate || '');
    if (selectedCustomer.heightCm) setHeightCmInput(String(selectedCustomer.heightCm));
    if (selectedCustomer.idealWeightKg) setIdealWeightInput(String(selectedCustomer.idealWeightKg));
  }, [selectedCustomer]);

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
  const effectiveAge = parseInt(ageInput, 10) || (selectedCustomer?.age || 0);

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

  const suggestedIdealWeight = useMemo(
    () => getSuggestedIdealWeight(effectiveHeightCm, gender),
    [effectiveHeightCm, gender]
  );

  const suggestedBmr = useMemo(
    () => getSuggestedBmr(effectiveWeightKg, effectiveHeightCm, effectiveAge, gender),
    [effectiveWeightKg, effectiveHeightCm, effectiveAge, gender]
  );

  const effectiveIdealWeight = idealWeightInput ? parseFloat(idealWeightInput) : undefined;
  const effectiveTargetWeight = targetWeightInput ? parseFloat(targetWeightInput) : effectiveIdealWeight;
  const effectiveBodyFat = bodyFatInput ? parseFloat(bodyFatInput) : undefined;
  const effectiveTargetFat = targetFatInput ? parseFloat(targetFatInput) : undefined;

  // Live Target Checks (for right-side card)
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
    if (!selectedCustomerId) {
      alert('Please select a customer first.');
      return;
    }
    if (effectiveHeightCm <= 0 || effectiveWeightKg <= 0) {
      alert('Please enter valid Height and Weight values.');
      return;
    }

    const saved = addBmiRecord({
      customerId: selectedCustomerId,
      dateOfJoining: dateOfJoining || undefined,
      gender,
      age: ageInput ? parseInt(ageInput, 10) : undefined,
      occupation: occupation.trim() || undefined,
      spouseName: spouseName.trim() || undefined,
      spouseDob: spouseDob || undefined,
      spouseOccupation: spouseOccupation.trim() || undefined,
      noOfKids: noOfKids !== '' ? parseInt(noOfKids, 10) : undefined,
      kidsDob: kidsDob.trim() || undefined,
      anniversaryDate: anniversaryDate || undefined,
      bodyAge: bodyAgeInput ? parseInt(bodyAgeInput, 10) : undefined,
      heightCm: effectiveHeightCm,
      weightKg: effectiveWeightKg,
      idealWeightKg: effectiveIdealWeight,
      bmiOverride: bmiManualInput ? parseFloat(bmiManualInput) : undefined,
      bmr: bmrInput ? parseFloat(bmrInput) : (suggestedBmr || undefined),
      targetWeightKg: effectiveTargetWeight,
      targetFatPercent: effectiveTargetFat,
      bodyFatPercent: effectiveBodyFat,
      visceralFat: visceralFatInput ? parseFloat(visceralFatInput) : undefined,
      chestCm: chestCmInput ? parseFloat(chestCmInput) : undefined,
      waistCm: waistCmInput ? parseFloat(waistCmInput) : undefined,
      hipCm: hipCmInput ? parseFloat(hipCmInput) : undefined,
      notes: assessmentNotes.trim() || undefined,
      date: checkDate,
    });

    if (saved) {
      setToastMessage(`Body Assessment saved for ${saved.customerName} (BMI: ${saved.bmi})`);
      setTimeout(() => setToastMessage(null), 5000);
      // Clear current numeric measurement entries while keeping personal/height
      setWeightKgInput('');
      setBodyAgeInput('');
      setBodyFatInput('');
      setVisceralFatInput('');
      setBmrInput('');
      setBmiManualInput('');
      setChestCmInput('');
      setWaistCmInput('');
      setHipCmInput('');
      setTargetWeightInput('');
      setTargetFatInput('');
      setAssessmentNotes('');
    }
  };

  // Search filtered history records
  const filteredRecords = useMemo(() => {
    const q = historySearch.toLowerCase().trim();
    return bmiRecords.filter(r => {
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.includes(q) ||
        r.customerId.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [bmiRecords, historySearch]);

  // Targeted Weight & Fat Goals List:
  // Rule: Include ONLY when Weight & Target Weight differ OR Fat & Target Fat differ.
  // If BOTH are the same (or identical Weight & Fat as previous entry for same customer), DO NOT include in the list!
  const targetedGoalsList = useMemo(() => {
    const seenPairs = new Set<string>();
    return filteredRecords.filter(rec => {
      const t = computeTargetMetrics(rec);
      if (t.bothSameOrNone) return false;

      // Also prevent listing duplicate consecutive/identical Weight & Fat for the same customer
      const dedupKey = `${rec.customerId}|${rec.weightKg}|${rec.bodyFatPercent ?? 'na'}`;
      if (seenPairs.has(dedupKey)) return false;
      seenPairs.add(dedupKey);
      return true;
    });
  }, [filteredRecords]);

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
                <Activity className="w-3.5 h-3.5 text-gold-400" /> Customer Service Record
              </span>
              <span className="text-xs font-bold text-emerald-300 bg-emerald-900/60 px-3 py-1 rounded-full border border-emerald-700/50">
                Body Composition • Measurements • Family Profile
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              Body Assessment & Transformation Card
            </h1>
            <p className="text-xs md:text-sm text-emerald-200/80 mt-1 max-w-2xl font-medium">
              Complete member body assessment sheet including Fat %, V.Fat, BMR, BMI, Body Age, Ideal Weight, Chest/Waist/Hip, and family details.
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
        {/* Left: Full 21-Field Customer Service Card Form (8 cols) */}
        <form onSubmit={handleSaveAssessment} className="lg:col-span-8 bg-white rounded-3xl p-6 border border-emerald-100/90 shadow-sm space-y-6">
          {/* Customer & Date Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-emerald-100">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Select Customer *
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => {
                  setSelectedCustomerId(e.target.value);
                  setHeightCmInput('');
                  setIdealWeightInput('');
                }}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="">-- Select Registered Member --</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.phone}) • {c.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Assessment Date *
              </label>
              <input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white text-xs font-semibold text-slate-900"
              />
            </div>
          </div>

          {/* SECTION 1: Body Composition & Metabolic Metrics (Card Left & Middle) */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-brand-600" />
              <span>1. Body Composition & Metabolic Readings</span>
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

              {/* Ideal Weight */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase">Ideal Weight</label>
                  {suggestedIdealWeight && !idealWeightInput && (
                    <button
                      type="button"
                      onClick={() => setIdealWeightInput(String(suggestedIdealWeight))}
                      className="text-[9px] font-black text-brand-700 hover:underline cursor-pointer"
                    >
                      Use {suggestedIdealWeight}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="0.1"
                  min="20"
                  max="200"
                  value={idealWeightInput}
                  onChange={(e) => setIdealWeightInput(e.target.value)}
                  placeholder={suggestedIdealWeight ? `e.g. ${suggestedIdealWeight}` : 'e.g. 66'}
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
              <span>2. Targeted Weight & Fat Goals</span>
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
                  placeholder={idealWeightInput ? `Defaults to Ideal Weight (${idealWeightInput} kg)` : 'e.g. 66'}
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
                  placeholder={gender === 'Male' ? 'e.g. 18%' : 'e.g. 25%'}
                  className="w-full px-3 py-2 rounded-xl border border-gold-300 bg-white text-xs font-black text-slate-900"
                />
              </div>
              <p className="sm:col-span-2 text-[10px] text-amber-900 font-semibold">
                Note: Targeted Weight & Fat appear in the Targets list below. If both current &amp; target values are identical, the entry is automatically omitted.
              </p>
            </div>
          </div>

          {/* SECTION 3: Personal, Joining & Family Details (Card Right Block) */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-brand-600" />
              <span>3. Joining & Family Record Details</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Date of Joining</label>
                <input
                  type="date"
                  value={dateOfJoining}
                  onChange={(e) => setDateOfJoining(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Age</label>
                <input
                  type="number"
                  min="1"
                  max="110"
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  placeholder="e.g. 34"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Occupation</label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="e.g. Teacher"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Spouse Name</label>
                <input
                  type="text"
                  value={spouseName}
                  onChange={(e) => setSpouseName(e.target.value)}
                  placeholder="e.g. J. Babu"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Spouse D.O.B</label>
                <input
                  type="date"
                  value={spouseDob}
                  onChange={(e) => setSpouseDob(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Spouse Occupation</label>
                <input
                  type="text"
                  value={spouseOccupation}
                  onChange={(e) => setSpouseOccupation(e.target.value)}
                  placeholder="e.g. Driver"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">No. of Kids</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={noOfKids}
                  onChange={(e) => setNoOfKids(e.target.value)}
                  placeholder="e.g. 2"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Anniversary Date</label>
                <input
                  type="date"
                  value={anniversaryDate}
                  onChange={(e) => setAnniversaryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>

              <div className="col-span-2 sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Kid&apos;s D.O.B</label>
                <input
                  type="text"
                  value={kidsDob}
                  onChange={(e) => setKidsDob(e.target.value)}
                  placeholder="e.g. 07/05/2016, 08/03/2018"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Assessment Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Coach Notes (Optional)</label>
            <input
              type="text"
              value={assessmentNotes}
              onChange={(e) => setAssessmentNotes(e.target.value)}
              placeholder="Any dietary observation or morning check remarks..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50/50 focus:bg-white outline-none"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-emerald-700 hover:from-brand-500 hover:to-emerald-600 text-white font-black text-xs shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-gold-300" />
              <span>Save Body Assessment Record</span>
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
                <p className="text-[10px] font-bold uppercase text-gold-400">Healthy BMI Range</p>
                <p className="font-black text-white text-sm mt-0.5">{liveBmiCalc.idealWeightRange}</p>
              </div>
              <div className="bg-emerald-950/60 p-3 rounded-2xl border border-emerald-800/60">
                <p className="text-[10px] font-bold uppercase text-gold-400">Est. BMR</p>
                <p className="font-black text-emerald-300 text-sm mt-0.5">
                  {bmrInput ? `${bmrInput} kcal` : suggestedBmr ? `${suggestedBmr} kcal` : '--'}
                </p>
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
              Members with active Weight or Fat targets. Entries where current &amp; target values are identical are automatically excluded.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-amber-50/50 border-b border-gold-200/60 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Current Weight vs Ideal / Target</th>
                <th className="py-3.5 px-4">Targeted Weight</th>
                <th className="py-3.5 px-4">Current Fat vs Target Fat</th>
                <th className="py-3.5 px-4">Targeted Fat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {targetedGoalsList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    <Flame className="w-8 h-8 mx-auto text-amber-200 mb-1.5" />
                    <p className="font-bold text-slate-600">No differing Targeted Weight or Fat entries</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Targets appear here when Ideal/Targeted Weight differs from Current Weight or Target Fat differs from Current Fat.
                    </p>
                  </td>
                </tr>
              ) : (
                targetedGoalsList.map(rec => {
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
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION B: FULL BODY ASSESSMENT HISTORY TABLE */}
      <div className="bg-white rounded-3xl shadow-sm border border-emerald-100/80 overflow-hidden">
        <div className="p-5 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-brand-600" />
              <span>Body Assessment Complete Records</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                {bmiRecords.length} Records
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Full customer card metrics including body composition, measurements, family details &amp; targets.
            </p>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search member name or phone..."
              className="pl-8 pr-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand-500 outline-none w-56"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-emerald-50/40 border-b border-emerald-100 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Date &amp; Joined</th>
                <th className="py-3.5 px-4">Customer &amp; Family Details</th>
                <th className="py-3.5 px-4">Height / Weight / Ideal</th>
                <th className="py-3.5 px-4">Fat / V.Fat / BMR / Body Age</th>
                <th className="py-3.5 px-4">BMI Status</th>
                <th className="py-3.5 px-4">Chest / Waist / Hip</th>
                <th className="py-3.5 px-4">Targeted Weight &amp; Fat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Scale className="w-9 h-9 mx-auto text-emerald-200 mb-2" />
                    <p className="font-bold text-slate-600">No Body Assessments recorded yet</p>
                    <p className="text-xs text-slate-400 mt-0.5">Fill out the Customer Service Record card above to record the first assessment.</p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map(rec => {
                  const st = getCategoryStyle(rec.category);
                  const t = computeTargetMetrics(rec);
                  return (
                    <tr key={rec.id} className="hover:bg-emerald-50/20 transition-colors align-top">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-800">{formatDate(rec.date)}</p>
                        {rec.dateOfJoining && (
                          <p className="text-[10px] text-slate-500 mt-0.5">Joined: {formatDate(rec.dateOfJoining)}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-black text-slate-900">{rec.customerName}</p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {rec.customerPhone} • {rec.gender}, {rec.age}y
                        </p>
                        {rec.occupation && (
                          <p className="text-[10px] text-slate-600">Occ: {rec.occupation}</p>
                        )}
                        {rec.spouseName && (
                          <p className="text-[10px] text-slate-600">
                            Spouse: {rec.spouseName} {rec.spouseOccupation ? `(${rec.spouseOccupation})` : ''}
                          </p>
                        )}
                        {(rec.noOfKids !== undefined || rec.anniversaryDate) && (
                          <p className="text-[10px] text-slate-500">
                            {rec.noOfKids !== undefined ? `Kids: ${rec.noOfKids}` : ''}
                            {rec.anniversaryDate ? ` • Anniv: ${formatDate(rec.anniversaryDate)}` : ''}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 space-y-0.5">
                        <p className="font-bold text-slate-900">{rec.heightCm} cm • {rec.weightKg} kg</p>
                        {rec.idealWeightKg && (
                          <p className="text-[10px] text-emerald-700 font-bold">Ideal Wt: {rec.idealWeightKg} kg</p>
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

                      <td className="py-3.5 px-4 space-y-1">
                        {t.bothSameOrNone ? (
                          <span className="text-[11px] text-slate-400 font-medium">—</span>
                        ) : (
                          <>
                            {t.hasWeightGoal && (
                              <span className="block px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200 w-fit">
                                Target Wt: {t.effectiveTargetWeight} kg ({t.weightDelta > 0 ? '+' : ''}{t.weightDelta} kg)
                              </span>
                            )}
                            {t.hasFatGoal && (
                              <span className="block px-2 py-0.5 rounded-lg text-[10px] font-black bg-rose-50 text-rose-800 border border-rose-200 w-fit">
                                Target Fat: {t.effectiveTargetFat}% ({t.fatDelta > 0 ? '+' : ''}{t.fatDelta}%)
                              </span>
                            )}
                          </>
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
