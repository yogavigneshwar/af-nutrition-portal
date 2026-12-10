'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, ChevronDown, UserCheck } from 'lucide-react';
import { Customer } from '../../types';

interface SearchableCustomerSelectProps {
  customers: Customer[];
  value: string;
  onChange: (customerId: string) => void;
  placeholder?: string;
  required?: boolean;
  showShakeBalance?: boolean;
}

export const SearchableCustomerSelect: React.FC<SearchableCustomerSelectProps> = ({
  customers,
  value,
  onChange,
  placeholder = 'Type name, phone, or ID to search member...',
  required = false,
  showShakeBalance = false,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedCustomer = useMemo(
    () => customers.find(c => c.id === value) || null,
    [customers, value]
  );

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const matches = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = q
      ? customers.filter(
          c =>
            c.fullName.toLowerCase().includes(q) ||
            (c.phone || '').includes(q) ||
            c.id.toLowerCase().includes(q)
        )
      : customers;
    return list.slice(0, 40);
  }, [customers, query]);

  const handleSelect = (cust: Customer) => {
    onChange(cust.id);
    setQuery('');
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setIsOpen(true);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Hidden required input for native form validation if required */}
      {required && (
        <input
          type="text"
          value={value}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      )}

      {selectedCustomer && !isOpen ? (
        <div
          onClick={() => setIsOpen(true)}
          className="w-full px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50/60 flex items-center justify-between gap-2 cursor-pointer hover:bg-emerald-50 transition-colors"
        >
          <div className="flex items-center space-x-2 min-w-0">
            <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-black text-slate-900 truncate">
                {selectedCustomer.fullName}
              </p>
              <p className="text-[10px] text-slate-600 font-mono truncate">
                {selectedCustomer.phone} • {selectedCustomer.id}
                {showShakeBalance ? ` • ${selectedCustomer.remainingShakes} shakes left` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-1 shrink-0">
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-lg hover:bg-emerald-200/70 text-slate-500 hover:text-slate-800 cursor-pointer"
              title="Change customer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </div>
        </div>
      ) : (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder={selectedCustomer ? `${selectedCustomer.fullName} (Type to change...)` : placeholder}
            className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-emerald-300 bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {isOpen && (
        <div className="absolute z-40 mt-1.5 w-full bg-white rounded-2xl border border-emerald-200 shadow-2xl max-h-64 overflow-y-auto custom-scrollbar divide-y divide-slate-100">
          <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 flex items-center justify-between sticky top-0 border-b border-slate-100">
            <span>
              {query.trim()
                ? `Matching members (${matches.length})`
                : `Showing top ${matches.length} of ${customers.length} members — type to search`}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Close
            </button>
          </div>

          {matches.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              No member matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            matches.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelect(c)}
                className={`w-full text-left px-3.5 py-2.5 hover:bg-emerald-50 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  c.id === value ? 'bg-emerald-50/80' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 truncate">{c.fullName}</p>
                  <p className="text-[10px] text-slate-500 font-mono truncate">
                    {c.phone} • {c.id} • {c.customerType}
                  </p>
                </div>
                {showShakeBalance && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                    {c.remainingShakes} left
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
