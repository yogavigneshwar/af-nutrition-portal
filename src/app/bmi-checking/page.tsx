'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Activity, User, Scale, Ruler, Calculator, CheckCircle2,
  Printer, Search, Sparkles, ArrowRight, HeartPulse, Calendar,
  Receipt, TrendingDown, TrendingUp, AlertCircle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { calculateBmi, formatCurrency, formatDate, getLocalDateString } from '../../lib/utils';
import { Invoice } from '../../types';
import { InvoiceModal } from '../../components/common/InvoiceModal';

function BmiCheckingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const paramCustomerId = searchParams.get('customer') || '';
  const paramBillId = searchParams.get('bill') || '';

  const { customers, invoices, bmiRecords, addBmiRecord } = useApp();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(paramCustomerId);
  const [heightMode, setHeightMode] = useState<'cm' | 'ft'>('cm');
  const [heightCmInput, setHeightCmInput] = useState<string>('');
  const [heightFeet, setHeightFeet] = useState<string>('');
  const [heightInches, setHeightInches] = useState<string>('');
  const [weightKgInput, setWeightKgInput] = useState<string>('');
  const [targetWeightInput, setTargetWeightInput] = useState<string>('');
  const [bodyFatInput, setBodyFatInput] = useState<string>('');
  const [visceralFatInput, setVisceralFatInput] = useState<string>('');
  const [waistCmInput, setWaistCmInput] = useState<string>('');
  const [bmiNotes, setBmiNotes] = useState<string>('');
  const [checkDate, setCheckDate] = useState<string>(getLocalDateString());

  const [historySearch, setHistorySearch] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Registration Enrollment Bill Modal (shown right after registration redirect)
  const [billInvoice, setBillInvoice] = useState<Invoice | null>(null);
  const [showBillModal, setShowBillModal] = useState(false);

  // Sync customer & registration bill from query params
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

  // Pre-fill previous height if customer already had a BMI record
  useEffect(() => {
    if (selectedCustomer && selectedCustomer.heightCm && !heightCmInput) {
      setHeightCmInput(String(selectedCustomer.heightCm));
    }
  }, [selectedCustomer]);

  // Compute effective height in cm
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

  const liveBmi = useMemo(
    () => calculateBmi(effectiveHeightCm, effectiveWeightKg),
    [effectiveHeightCm, effectiveWeightKg]
  );

  const weightDifferenceGuidance = useMemo(() => {
    if (!liveBmi.bmi || !effectiveWeightKg) return null;
    if (effectiveWeightKg < liveBmi.idealMinKg) {
      const diff = Math.round((liveBmi.idealMinKg - effectiveWeightKg) * 10) / 10;
      return { type: 'gain' as const, text: `Gain ~${diff} kg to reach normal BMI` };
    }
    if (effectiveWeightKg > liveBmi.idealMaxKg) {
      const diff = Math.round((effectiveWeightKg - liveBmi.idealMaxKg) * 10) / 10;
      return { type: 'lose' as const, text: `Target -${diff} kg to reach ideal range` };
    }
    return { type: 'ideal' as const, text: 'Within healthy BMI weight range!' };
  }, [liveBmi, effectiveWeightKg]);

  const getCategoryStyle = (category: string) => {
    switch (category) {
      case 'Underweight':
        return { badge: 'bg-sky-100 text-sky-800 border-sky-300', barColor: 'bg-sky-500', textColor: 'text-sky-700' };
      case 'Normal Weight':
        return { badge: 'bg-emerald-100 text-emerald-800 border-emerald-300', barColor: 'bg-emerald-500', textColor: 'text-emerald-700' };
      case 'Overweight':
        return { badge: 'bg-amber-100 text-amber-900 border-amber-300', barColor: 'bg-amber-500', textColor: 'text-amber-700' };
      case 'Obese':
        return { badge: 'bg-rose-100 text-rose-800 border-rose-300', barColor: 'bg-rose-500', textColor: 'text-rose-700' };
      default:
        return { badge: 'bg-slate-100 text-slate-700 border-slate-300', barColor: 'bg-slate-400', textColor: 'text-slate-700' };
    }
  };

  // Scale position (BMI 14 to 40 mapped to 0% - 100%)
  const bmiGaugePercent = useMemo(() => {
    if (!liveBmi.bmi) return 0;
    return Math.max(2, Math.min(98, ((liveBmi.bmi - 14) / (40 - 14)) * 100));
  }, [liveBmi.bmi]);

  const handleSaveBmi = (e: React.FormEvent) => {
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
      heightCm: effectiveHeightCm,
      weightKg: effectiveWeightKg,
      targetWeightKg: targetWeightInput ? parseFloat(targetWeightInput) : undefined,
      bodyFatPercent: bodyFatInput ? parseFloat(bodyFatInput) : undefined,
      visceralFat: visceralFatInput ? parseFloat(visceralFatInput) : undefined,
      waistCm: waistCmInput ? parseFloat(waistCmInput) : undefined,
      notes: bmiNotes.trim() || undefined,
      date: checkDate,
    });

    if (saved) {
      setToastMessage(`BMI Check saved for ${saved.customerName}: ${saved.bmi} (${saved.category})!`);
      setTimeout(() => setToastMessage(null), 5000);
      setWeightKgInput('');
      setTargetWeightInput('');
      setBodyFatInput('');
      setVisceralFatInput('');
      setWaistCmInput('');
      setBmiNotes('');
    }
  };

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

  const handleCloseBillModal = () => {
    setShowBillModal(false);
    // Remove ?bill=... param cleanly from URL while preserving customer selection
    if (selectedCustomerId) {
      router.replace(`/bmi-checking?customer=${encodeURIComponent(selectedCustomerId)}`);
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
                <Activity className="w-3.5 h-3.5 text-gold-400" /> Wellness Assessment Station
              </span>
              <span className="text-xs font-bold text-emerald-300 bg-emerald-900/60 px-3 py-1 rounded-full border border-emerald-700/50">
                Height • Weight • Body Composition
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              BMI Checking & Body Assessment
            </h1>
            <p className="text-xs md:text-sm text-emerald-200/80 mt-1 max-w-2xl font-medium">
              Record member height, weight, ideal weight range, and body metrics right after registration or during weekly check-ins.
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

      {/* Main Two-Column Assessment Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Form Inputs (7 cols) */}
        <form onSubmit={handleSaveBmi} className="lg:col-span-7 bg-white rounded-3xl p-6 border border-emerald-100/90 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Calculator className="w-4 h-4 text-brand-600" />
              <span>Enter Customer Measurements</span>
            </h2>
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
              Metric Auto-Calculation
            </span>
          </div>

          {/* Select Customer & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Select Customer *
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => {
                  setSelectedCustomerId(e.target.value);
                  setHeightCmInput('');
                }}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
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
                Check Date *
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

          {/* Selected Customer Quick Strip */}
          {selectedCustomer && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-forest-900 to-brand-700 text-gold-300 font-black flex items-center justify-center text-xs">
                  {selectedCustomer.fullName.split(' ').map(n => n[0]).slice(0, 2).join('')}
                </div>
                <div>
                  <p className="font-black text-slate-900">{selectedCustomer.fullName}</p>
                  <p className="text-[11px] text-slate-600">
                    {selectedCustomer.gender}, {selectedCustomer.age} yrs • {selectedCustomer.currentProgram}
                  </p>
                </div>
              </div>
              {selectedCustomer.bmi ? (
                <span className="px-2.5 py-1 rounded-xl bg-white border border-emerald-200 text-[11px] font-bold text-emerald-800">
                  Last BMI: <strong>{selectedCustomer.bmi}</strong> ({selectedCustomer.weightKg} kg)
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                  First BMI Check
                </span>
              )}
            </div>
          )}

          {/* Height & Weight Primary Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80">
            {/* Height */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1">
                  <Ruler className="w-3.5 h-3.5 text-brand-600" />
                  <span>Height *</span>
                </label>
                <div className="flex items-center space-x-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setHeightMode('cm')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer ${heightMode === 'cm' ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
                  >
                    cm
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeightMode('ft')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer ${heightMode === 'ft' ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
                  >
                    ft / in
                  </button>
                </div>
              </div>

              {heightMode === 'cm' ? (
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="50"
                    max="250"
                    value={heightCmInput}
                    onChange={(e) => setHeightCmInput(e.target.value)}
                    placeholder="e.g. 168"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white text-sm font-black text-slate-900 focus:ring-2 focus:ring-brand-500/20 outline-none"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">cm</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={heightFeet}
                      onChange={(e) => setHeightFeet(e.target.value)}
                      placeholder="5"
                      required
                      className="w-full px-3 py-2.5 rounded-xl border border-emerald-300 bg-white text-sm font-black text-slate-900 outline-none"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">ft</span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="11"
                      value={heightInches}
                      onChange={(e) => setHeightInches(e.target.value)}
                      placeholder="6"
                      className="w-full px-3 py-2.5 rounded-xl border border-emerald-300 bg-white text-sm font-black text-slate-900 outline-none"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">in</span>
                  </div>
                </div>
              )}
              {heightMode === 'ft' && effectiveHeightCm > 0 && (
                <p className="text-[10px] text-emerald-700 font-bold mt-1">Converted: {effectiveHeightCm} cm</p>
              )}
            </div>

            {/* Weight */}
            <div>
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1 mb-1.5">
                <Scale className="w-3.5 h-3.5 text-gold-600" />
                <span>Current Weight (kg) *</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min="15"
                  max="300"
                  value={weightKgInput}
                  onChange={(e) => setWeightKgInput(e.target.value)}
                  placeholder="e.g. 74.5"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white text-sm font-black text-slate-900 focus:ring-2 focus:ring-brand-500/20 outline-none"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">kg</span>
              </div>
            </div>
          </div>

          {/* Additional Wellness Metrics for BMI Assessment */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                min="20"
                max="250"
                value={targetWeightInput}
                onChange={(e) => setTargetWeightInput(e.target.value)}
                placeholder="e.g. 65"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Body Fat (%)</label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="70"
                value={bodyFatInput}
                onChange={(e) => setBodyFatInput(e.target.value)}
                placeholder="e.g. 26.5"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Visceral Fat</label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="50"
                value={visceralFatInput}
                onChange={(e) => setVisceralFatInput(e.target.value)}
                placeholder="e.g. 9"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Waist (cm)</label>
              <input
                type="number"
                step="0.5"
                min="30"
                max="200"
                value={waistCmInput}
                onChange={(e) => setWaistCmInput(e.target.value)}
                placeholder="e.g. 88"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
              />
            </div>
          </div>

          {/* Coach Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Assessment Notes (Optional)</label>
            <input
              type="text"
              value={bmiNotes}
              onChange={(e) => setBmiNotes(e.target.value)}
              placeholder="e.g. Morning empty stomach reading, metabolism check..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50/50 focus:bg-white outline-none"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-emerald-700 hover:from-brand-500 hover:to-emerald-600 text-white font-black text-xs shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-gold-300" />
              <span>Save BMI Check Record</span>
            </button>
          </div>
        </form>

        {/* Right: Live BMI Readout & Scale Card (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-gradient-to-br from-forest-950 via-forest-900 to-brand-950 rounded-3xl p-6 text-white border border-emerald-800/70 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gold-400 flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-gold-400" /> Live BMI Assessment
              </span>
              {liveBmi.bmi > 0 && (
                <span className={`px-3 py-1 rounded-full text-xs font-black border ${getCategoryStyle(liveBmi.category).badge}`}>
                  {liveBmi.category}
                </span>
              )}
            </div>

            {/* Big BMI Readout */}
            <div className="text-center py-4 bg-white/5 rounded-2xl border border-white/10">
              <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-300/80">Calculated Body Mass Index</p>
              <p className="text-5xl font-black text-white mt-1 font-mono">
                {liveBmi.bmi > 0 ? liveBmi.bmi.toFixed(1) : '--.-'}
              </p>
              <p className="text-xs text-emerald-200/80 mt-1">
                {effectiveHeightCm > 0 ? `${effectiveHeightCm} cm` : 'Height --'} • {effectiveWeightKg > 0 ? `${effectiveWeightKg} kg` : 'Weight --'}
              </p>
            </div>

            {/* Visual BMI Spectrum Bar */}
            <div className="space-y-2">
              <div className="relative h-3.5 rounded-full overflow-hidden flex">
                <div className="w-[18%] bg-sky-400" title="Underweight < 18.5" />
                <div className="w-[25%] bg-emerald-500" title="Normal 18.5 - 24.9" />
                <div className="w-[19%] bg-amber-400" title="Overweight 25 - 29.9" />
                <div className="w-[38%] bg-rose-500" title="Obese 30+" />
                {liveBmi.bmi > 0 && (
                  <div
                    className="absolute top-0 bottom-0 w-1.5 bg-white ring-2 ring-slate-950 rounded-full transition-all duration-300"
                    style={{ left: `calc(${bmiGaugePercent}% - 3px)` }}
                  />
                )}
              </div>
              <div className="flex justify-between text-[10px] font-bold text-emerald-200/70">
                <span>Under (&lt;18.5)</span>
                <span>Normal (18.5-24.9)</span>
                <span>Over (25-29.9)</span>
                <span>Obese (30+)</span>
              </div>
            </div>

            {/* Ideal Weight Guidance */}
            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-emerald-800/60">
              <div className="bg-emerald-950/60 p-3 rounded-2xl border border-emerald-800/60">
                <p className="text-[10px] font-bold uppercase text-gold-400">Healthy Weight Range</p>
                <p className="font-black text-white text-sm mt-0.5">{liveBmi.idealWeightRange}</p>
              </div>
              <div className="bg-emerald-950/60 p-3 rounded-2xl border border-emerald-800/60">
                <p className="text-[10px] font-bold uppercase text-gold-400">Goal Guidance</p>
                <p className="font-bold text-emerald-200 text-xs mt-0.5">
                  {weightDifferenceGuidance ? weightDifferenceGuidance.text : 'Enter height & weight'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BMI Assessment History Log */}
      <div className="bg-white rounded-3xl shadow-sm border border-emerald-100/80 overflow-hidden">
        <div className="p-5 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-brand-600" />
              <span>Customer BMI Assessment History</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                {bmiRecords.length} Records
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track body transformation, weight delta, and BMI progression over time.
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
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Customer Details</th>
                <th className="py-3.5 px-4">Height & Weight</th>
                <th className="py-3.5 px-4">BMI Score & Status</th>
                <th className="py-3.5 px-4">Body Composition</th>
                <th className="py-3.5 px-4">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Scale className="w-9 h-9 mx-auto text-emerald-200 mb-2" />
                    <p className="font-bold text-slate-600">No BMI checks recorded yet</p>
                    <p className="text-xs text-slate-400 mt-0.5">Select a customer above and enter their height & weight to log their first BMI check.</p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map(rec => {
                  const st = getCategoryStyle(rec.category);
                  return (
                    <tr key={rec.id} className="hover:bg-emerald-50/20 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-700">{formatDate(rec.date)}</td>
                      <td className="py-3.5 px-4">
                        <p className="font-black text-slate-900">{rec.customerName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{rec.customerPhone} • {rec.customerId}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{rec.heightCm} cm • {rec.weightKg} kg</p>
                        {rec.targetWeightKg && (
                          <p className="text-[10px] text-emerald-700 font-semibold">Target: {rec.targetWeightKg} kg</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-slate-900 font-mono">{rec.bmi.toFixed(1)}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${st.badge}`}>
                            {rec.category}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">Ideal: {rec.idealWeightRange}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-slate-600 space-y-0.5">
                        {rec.bodyFatPercent ? <p>Fat: <strong>{rec.bodyFatPercent}%</strong></p> : null}
                        {rec.visceralFat ? <p>Visceral: <strong>{rec.visceralFat}</strong></p> : null}
                        {rec.waistCm ? <p>Waist: <strong>{rec.waistCm} cm</strong></p> : null}
                        {!rec.bodyFatPercent && !rec.visceralFat && !rec.waistCm && <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">{rec.notes || '—'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Registration Enrollment Bill Modal (shown automatically right after registration) */}
      <InvoiceModal
        isOpen={showBillModal}
        invoice={billInvoice}
        onClose={handleCloseBillModal}
        closeButtonLabel="Continue to BMI Checking →"
      />
    </div>
  );
}

export default function BmiCheckingPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-slate-500">Loading BMI Checking Station...</div>}>
      <BmiCheckingContent />
    </Suspense>
  );
}
