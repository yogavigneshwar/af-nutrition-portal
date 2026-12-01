'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
  Search, UtensilsCrossed, Users, UserPlus, Lock, AlertCircle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ProductCard } from '../../components/pos/ProductCard';
import { CartDrawer } from '../../components/pos/CartDrawer';

function PosContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const preCustomerId = searchParams.get('customer');

  const { 
    products, 
    customers, 
    addToCart, 
    billPersons, 
    setBillPersons, 
    activePersonId, 
    setActivePersonId 
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Handle URL param customer pre-selection without wiping active bill if already present
  useEffect(() => {
    if (preCustomerId && customers.length > 0) {
      const cust = customers.find(c => c.id === preCustomerId);
      if (cust) {
        setBillPersons(prev => {
          const exists = prev.find(p => p.customerId === cust.id);
          if (exists) {
            setActivePersonId(exists.id);
            return prev;
          }
          const newId = `p-${Date.now()}`;
          setActivePersonId(newId);
          return [
            ...prev,
            { id: newId, name: cust.fullName, isMember: true, customerId: cust.id, phone: cust.phone }
          ];
        });
        router.replace('/pos');
      }
    }
  }, [preCustomerId, customers, setBillPersons, setActivePersonId, router]);

  const activePerson = billPersons.find(p => p.id === activePersonId) || billPersons[0] || null;

  // Rule #2: Cannot add shakes/add-ons before a member (or walk-in guest) is added & selected
  const canAddProducts = Boolean(
    activePerson && (activePerson.isMember ? Boolean(activePerson.customerId) : activePerson.name.trim().length > 0)
  );

  const handleQuickAddMemberSlot = () => {
    const newId = `p-${Date.now()}`;
    setBillPersons(prev => [...prev, { id: newId, name: '', isMember: true }]);
    setActivePersonId(newId);
  };

  const handleQuickAddWalkIn = () => {
    const newId = `p-${Date.now()}`;
    setBillPersons(prev => [...prev, { id: newId, name: 'Walk-in Guest', isMember: false }]);
    setActivePersonId(newId);
  };

  const categories = ['All', 'Combos', 'Shakes', 'Energy Teas', 'Add-ons', 'Protein Snacks'];

  // Filter products by category and search term
  const filteredProducts = products.filter(p => {
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesQuery = p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         p.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         p.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery && p.active;
  });

  return (
    <div className="flex flex-col xl:flex-row gap-6 h-[calc(100vh-100px)]">
      {/* Left Menu & Catalog Column */}
      <div className="flex-1 flex flex-col min-w-0 space-y-4 overflow-hidden">
        {/* Active Person Context Header Banner */}
        {canAddProducts && activePerson ? (
          <div className="bg-gradient-to-r from-forest-950 via-forest-900 to-[#032017] p-3.5 px-5 rounded-3xl border border-brand-700/40 text-white flex items-center justify-between shadow-sm shrink-0">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-xl bg-gold-500/20 text-gold-300 border border-gold-400/40 flex items-center justify-center font-black text-xs">
                <Users className="w-4 h-4 text-gold-400" />
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-gold-300 tracking-wider">
                  Ordering Drink / Item For:
                </p>
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <span>{activePerson.name}</span>
                  {activePerson.isMember ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      Active Member (₹0 Plan Quota)
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300 border border-slate-600/40">
                      Retail Guest
                    </span>
                  )}
                </h4>
              </div>
            </div>
            <div className="text-right text-xs hidden sm:block">
              <span className="text-[11px] text-brand-200/80 font-medium bg-white/10 px-3 py-1.5 rounded-xl border border-white/10">
                Single Bill • {billPersons.length} Person{billPersons.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-gradient-to-r from-amber-950 via-amber-900 to-forest-950 p-4 px-5 rounded-3xl border border-gold-400/60 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md shrink-0">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-gold-400 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-black text-gold-300 uppercase tracking-wider flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-gold-400" />
                  <span>Add Member Before Ordering</span>
                </p>
                <p className="text-[11px] text-amber-100/90 font-medium mt-0.5">
                  Please select a Registered Member or add a Walk-in Guest first before adding shakes, teas, or add-ons.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <button
                type="button"
                onClick={handleQuickAddMemberSlot}
                className="px-3.5 py-2 rounded-xl bg-gold-400 hover:bg-gold-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Select Member</span>
              </button>
              <button
                type="button"
                onClick={handleQuickAddWalkIn}
                className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs border border-white/20 transition-all cursor-pointer"
              >
                + Walk-in Guest
              </button>
            </div>
          </div>
        )}

        {/* Top Filter Bar */}
        <div className="bg-white rounded-3xl p-4 border border-emerald-100/80 shadow-sm space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600/70" />
              <input
                type="text"
                placeholder="Search premium shakes, combos, energy teas, SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl bg-emerald-50/40 border border-emerald-200/70 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all placeholder:text-slate-400"
              />
            </div>

            <div className="text-xs font-bold text-slate-500 hidden sm:flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/60">
              <span className={`w-2 h-2 rounded-full ${canAddProducts ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span>{filteredProducts.length} items available</span>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center space-x-2 overflow-x-auto custom-scrollbar pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all ${
                  selectedCategory === cat
                    ? 'bg-gradient-to-r from-forest-900 to-brand-800 text-gold-300 shadow-md shadow-brand-950/20 border border-brand-700/50'
                    : 'bg-emerald-50/50 text-slate-700 hover:bg-emerald-100/60 hover:text-brand-900 border border-emerald-100/60'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
          {filteredProducts.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white rounded-3xl border border-emerald-100">
              <UtensilsCrossed className="w-10 h-10 text-emerald-200 mb-2" />
              <p className="text-xs font-bold text-slate-700">No products found</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Try searching with a different keyword or category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((prod) => (
                <ProductCard
                  key={prod.id}
                  product={prod}
                  disabled={!canAddProducts}
                  disabledReason="Select or add a member first before adding shakes or add-ons"
                  onAddToCart={(p) => {
                    if (!canAddProducts || !activePerson) return;
                    addToCart(
                      p, 
                      1, 
                      '', 
                      activePerson.name, 
                      activePerson.isMember, 
                      activePerson.customerId
                    );
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Cart & Checkout Drawer Column */}
      <div className="w-full xl:w-96 shrink-0 h-full">
        <CartDrawer
          billPersons={billPersons}
          setBillPersons={setBillPersons}
          activePersonId={activePersonId}
          setActivePersonId={setActivePersonId}
        />
      </div>
    </div>
  );
}

export default function PosPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-slate-500">Loading POS Terminal...</div>}>
      <PosContent />
    </Suspense>
  );
}
