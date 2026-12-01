import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount).replace('INR', 'Rs.');
}

export function formatDate(dateString: string): string {
  if (!dateString) return '-';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime(timeString: string): string {
  if (!timeString) return '-';
  if (timeString.includes(':')) {
    const [hours, minutes] = timeString.split(':');
    const h = parseInt(hours, 10);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const formattedH = h % 12 || 12;
    return `${formattedH}:${minutes} ${ampm}`;
  }
  return timeString;
}

export function calculateProgramDays(duration: string, customDays?: number): number {
  switch (duration) {
    case '3 Day Trial': return 3;
    case '15 Days': return 15;
    case '21 Days': return 21;
    case '30 Days': return 30;
    case '60 Days': return 60;
    case 'Custom': return customDays || 30;
    default: return 30;
  }
}

export function calculateTotalPlanCost(durationInDays: number, pricePerDay: number): number {
  return durationInDays * pricePerDay;
}

export function generateCustomerId(existingCount: number): string {
  const num = (existingCount + 1).toString().padStart(4, '0');
  return `AF-${new Date().getFullYear()}-${num}`;
}

export function generateOrderId(existingCount: number): string {
  const num = (existingCount + 1001).toString();
  return `ORD-${num}`;
}

export function generateInvoiceNumber(existingCount: number): string {
  const num = (existingCount + 1).toString().padStart(4, '0');
  return `INV-${new Date().getFullYear()}-${num}`;
}

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  if (!dateStr) return new Date();
  const [y, m, d] = dateStr.split('T')[0].split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return getLocalDateString(d);
}

export function getPlanDaysStats(startDateStr: string, endDateStr: string, fallbackDuration?: number) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);

  const msPerDay = 86400000;
  const rawTotal = Math.round((end.getTime() - start.getTime()) / msPerDay);
  const totalDays = rawTotal > 0 ? rawTotal : (fallbackDuration || 30);

  const isExpired = today.getTime() > end.getTime();
  const isNotStarted = today.getTime() < start.getTime();

  const daysRemaining = isExpired
    ? 0
    : isNotStarted
    ? totalDays
    : Math.max(0, Math.round((end.getTime() - today.getTime()) / msPerDay));

  const daysCompleted = isExpired
    ? totalDays
    : isNotStarted
    ? 0
    : Math.max(0, Math.min(totalDays, Math.round((today.getTime() - start.getTime()) / msPerDay)));

  return {
    totalDays,
    daysCompleted,
    daysRemaining,
    isExpired,
    isNotStarted,
  };
}

export function calculateBmi(heightCm: number, weightKg: number) {
  if (!heightCm || heightCm <= 0 || !weightKg || weightKg <= 0) {
    return {
      bmi: 0,
      category: 'Normal Weight' as const,
      idealMinKg: 0,
      idealMaxKg: 0,
      idealWeightRange: '-',
    };
  }
  const heightM = heightCm / 100;
  const rawBmi = weightKg / (heightM * heightM);
  const bmi = Math.round(rawBmi * 10) / 10;

  let category: 'Underweight' | 'Normal Weight' | 'Overweight' | 'Obese' = 'Normal Weight';
  if (bmi < 18.5) category = 'Underweight';
  else if (bmi < 25) category = 'Normal Weight';
  else if (bmi < 30) category = 'Overweight';
  else category = 'Obese';

  const idealMinKg = Math.round(18.5 * heightM * heightM * 10) / 10;
  const idealMaxKg = Math.round(24.9 * heightM * heightM * 10) / 10;

  return {
    bmi,
    category,
    idealMinKg,
    idealMaxKg,
    idealWeightRange: `${idealMinKg} - ${idealMaxKg} kg`,
  };
}
